<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class ScoringTier extends Model
{
    protected $table = 'mstr_scoring_tiers';

    protected $fillable = [
        'scoring_config_id',
        'tier_code',
        'tier_label',
        'min_score',
        'max_score',
        'color_hex',
        'badge_tone',
        'needs_intervention',
    ];

    protected $casts = [
        'min_score' => 'decimal:4',
        'max_score' => 'decimal:4',
        'needs_intervention' => 'boolean',
    ];

    public function scoringConfig(): BelongsTo
    {
        return $this->belongsTo(ScoringConfig::class, 'scoring_config_id');
    }
}
