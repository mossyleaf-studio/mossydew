<?php

declare(strict_types=1);

namespace App\Application\Identity\ListApiTokens;

use App\Application\Identity\ApiTokenView;
use App\Domain\Identity\ApiTokenRepository;

final readonly class ListApiTokensHandler
{
    public function __construct(private ApiTokenRepository $tokens)
    {
    }

    /**
     * @return list<ApiTokenView>
     */
    public function __invoke(): array
    {
        return array_map(ApiTokenView::of(...), $this->tokens->all());
    }
}
