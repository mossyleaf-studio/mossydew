IMAGE ?= docker.io/injust/mossydew
DEPLOY_HOST ?= debian@duprat.cloud
DEPLOY_DIR ?= /mnt/mossydew
APK_ALIAS = mossydew
APK_CN = MossyDew
CHECKS = cs phpstan deptrac audit crap lint-js test-js
CHECKS_AFTER = test-timing
MUTATION = mutation-changed
MUTATION_BEFORE = db-test-lanes
E2E_ENV = -e TEST_TOKEN=1
E2E_RESET = $(EXEC) php-e2e curl -sf -X POST http://localhost:2019/frankenphp/workers/restart
E2E_LANES ?= 4
PHPUNIT_PROCESSES ?= 4
RULES_TESTS = tests/test_gate.py
BRANCH_CHECKS = gate check

include common.mk
include android.mk

crap: PHPUNIT = php -d pcov.enabled=1 vendor/bin/paratest --processes=$(PHPUNIT_PROCESSES) --passthru-php="'-d' 'pcov.enabled=1'"
test: db-test-lanes

IOS_SDK = $(shell xcrun --show-sdk-path)
IOS_TYPECHECK = swiftc -typecheck -swift-version 6 -parse-as-library -target arm64-apple-ios17.0-macabi -sdk $(IOS_SDK) -F $(IOS_SDK)/System/iOSSupport/System/Library/Frameworks -I $(IOS_SDK)/System/iOSSupport/usr/lib/swift

.PHONY: ios ios-typecheck test-timing db-test-lanes journeys

db-test-lanes: db-test ## Copy the migrated test database for each paratest process (app_test1 … app_test$(PHPUNIT_PROCESSES))
	token=1; while [ $$token -le $(PHPUNIT_PROCESSES) ]; do \
		$(EXEC) database psql -U $(POSTGRES_USER) -d postgres -q -c "DROP DATABASE IF EXISTS app_test$$token WITH (FORCE)" -c "CREATE DATABASE app_test$$token TEMPLATE app_test" || exit 1; \
		token=$$((token + 1)); \
	done

test-timing: db-test ## Without coverage: the time budgets, the statistics and large boards of the mysteries, the exhaustive check of the deductions
	$(PHP) php bin/phpunit --group timing

ios: ## Generate and open the iPad/iPhone Xcode project (needs Xcode and brew install xcodegen; signing team in ios/Team.xcconfig)
	cd ios && xcodegen generate && open MossyDew.xcodeproj

ios-typecheck: ## Typecheck the iOS app and its widget against the Mac Catalyst SDK (the Command Line Tools are enough)
	cd ios && $(IOS_TYPECHECK) -module-name MossyDew MossyDew/*.swift Shared/*.swift && $(IOS_TYPECHECK) -module-name TodayWidget -application-extension TodayWidget/*.swift Shared/*.swift

journeys: ## Replay steps files of verify-mossydew, each on fresh fixtures (JOURNEYS="<files>"); takes the stack down
	.claude/skills/verify-mossydew/scripts/verify journeys $(JOURNEYS)
