<?php

declare(strict_types=1);

namespace App\Identity\Application\ChangeSettings;

use App\Identity\Application\CurrentUser;
use App\Identity\Application\SettingsEditor;
use App\Identity\Domain\UserRepository;
use App\Shared\Application\AtomicChange;
use App\Shared\Application\Transaction;

final readonly class ChangeSettingsHandler
{
    public function __construct(
        private CurrentUser $currentUser,
        private UserRepository $users,
        private SettingsEditor $editor,
        private AtomicChange $atomicChange,
        private Transaction $transaction,
    ) {
    }

    /**
     * @param array<mixed> $changes
     */
    public function __invoke(array $changes): void
    {
        $this->atomicChange->apply(function () use ($changes): void {
            $user = $this->users->lockedGet($this->currentUser->get()->id());
            $user->configure($this->editor->edit($user->settings(), $changes));
            $this->transaction->commit();
        });
    }
}
