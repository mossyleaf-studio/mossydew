<?php

declare(strict_types=1);

namespace App\Application\Identity\ChangeSettings;

use App\Application\AtomicChange;
use App\Application\Identity\CurrentUser;
use App\Application\Identity\SettingsEditor;
use App\Application\Transaction;
use App\Domain\Identity\UserRepository;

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
