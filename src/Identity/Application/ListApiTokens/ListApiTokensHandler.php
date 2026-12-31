<?php

declare(strict_types=1);

namespace App\Identity\Application\ListApiTokens;

use App\Identity\Application\ApiTokenView;
use App\Identity\Domain\ApiTokenRepository;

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
