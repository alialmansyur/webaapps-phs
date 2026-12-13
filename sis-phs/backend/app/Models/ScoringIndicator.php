<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class ScoringIndicator extends Model
{
    protected $table = 'mstr_scoring_indicators';

    protected $fillable = [
        'scoring_config_id',
        'indicator_id',
        'logic',
        'advice_text',
        'sort_order',
    ];

    public function scoringConfig(): BelongsTo
    {
        return $this->belongsTo(ScoringConfig::class, 'scoring_config_id');
    }

    public function indicator(): BelongsTo
    {
        return $this->belongsTo(Indicator::class, 'indicator_id');
    }
}
