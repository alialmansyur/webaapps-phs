<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class IndicatorRule extends Model
{
    protected $table = 'mstr_indicator_rules';

    protected $fillable = [
        'scoring_config_id',
        'indicator_id',
        'question_id',
        'target_min_age',
        'target_max_age',
        'target_gender',
        'weight',
        'passing_rule_type',
        'passing_values',
        'when_not_asked',
    ];

    protected $casts = [
        'target_min_age' => 'integer',
        'target_max_age' => 'integer',
        'weight' => 'float',
        'passing_values' => 'array',
    ];

    public function scoringConfig(): BelongsTo
    {
        return $this->belongsTo(ScoringConfig::class, 'scoring_config_id');
    }

    public function indicator(): BelongsTo
    {
        return $this->belongsTo(Indicator::class, 'indicator_id');
    }

    public function question(): BelongsTo
    {
        return $this->belongsTo(Question::class, 'question_id');
    }
}
