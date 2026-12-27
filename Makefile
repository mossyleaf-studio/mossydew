IMAGE ?= docker.io/injust/mossydew
DEPLOY_HOST ?= debian@duprat.cloud
DEPLOY_DIR ?= /mnt/mossydew
APK_ALIAS = mossydew
APK_CN = MossyDew
CHECKS_AFTER = test-timing
E2E_ENV = -e TEST_TOKEN=1
E2E_RESET = $(EXEC) php-e2e curl -sf -X POST http://localhost:2019/frankenphp/workers/restart
E2E_LANES ?= 4
PHPUNIT_PROCESSES ?= 4
RULES_BEFORE = rules-test

include common.mk
include android.mk

crap: PHPUNIT = php -d pcov.enabled=1 vendor/bin/paratest --processes=$(PHPUNIT_PROCESSES) --passthru-php="'-d' 'pcov.enabled=1'"
test: db-test-lanes

IOS_SDK = $(shell xcrun --show-sdk-path)
IOS_TYPECHECK = swiftc -typecheck -swift-version 6 -parse-as-library -target arm64-apple-ios17.0-macabi -sdk $(IOS_SDK) -F $(IOS_SDK)/System/iOSSupport/System/Library/Frameworks -I $(IOS_SDK)/System/iOSSupport/usr/lib/swift

.PHONY: gate rules-test ios ios-typecheck test-timing db-test-lanes

gate: ## What the pull request will check for what the branch changed, and the invariants, without the steps that passed on the same files (BASE=<commit>, default origin/main)
	mkdir -p var && lockf -k -t 3600 var/gate.lock python3 bin/gate.py $(or $(BASE),origin/main)

rules-test:
	python3 -m unittest tests/test_gate.py

db-test-lanes: db-test ## Copy the migrated test database for each paratest process (app_test1 … app_test$(PHPUNIT_PROCESSES))
	token=1; while [ $$token -le $(PHPUNIT_PROCESSES) ]; do \
		$(EXEC) database psql -U $(POSTGRES_USER) -d postgres -q -c "DROP DATABASE IF EXISTS app_test$$token WITH (FORCE)" -c "CREATE DATABASE app_test$$token TEMPLATE app_test" || exit 1; \
		token=$$((token + 1)); \
	done

test-timing: ## #[Group('timing')] without coverage: wall-clock budgets, and the statistics and large boards of the case generator, the exhaustive check of the deduction
	$(PHP) php bin/phpunit --group timing

ios: ## Generate and open the iPad/iPhone Xcode project (needs Xcode and brew install xcodegen; signing team in ios/Team.xcconfig)
	cd ios && xcodegen generate && open MossyDew.xcodeproj

ios-typecheck: ## Typecheck the iOS app and its widget against the Mac Catalyst SDK (the Command Line Tools are enough)
	cd ios && $(IOS_TYPECHECK) -module-name MossyDew MossyDew/*.swift Shared/*.swift && $(IOS_TYPECHECK) -module-name TodayWidget -application-extension TodayWidget/*.swift Shared/*.swift
