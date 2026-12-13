<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class ScoringConfig extends Model
{
    protected $table = 'mstr_scoring_configs';

    protected $fillable = [
        'period_id',
        'name',
        'version',
        'formula_type',
        'description',
        'is_active',
        'calculation_method',
        'aggregation_level',
        'is_published',
    ];

    protected $casts = [
        'is_active' => 'boolean',
        'is_published' => 'boolean',
    ];

    protected static function booted(): void
    {
        static::saving(function (ScoringConfig $config): void {
            if ($config->formula_type && empty($config->calculation_method)) {
                $config->calculation_method = $config->formula_type;
            } elseif ($config->calculation_method && empty($config->formula_type)) {
                $config->formula_type = $config->calculation_method;
            }

            if (isset($config->is_active)) {
                $config->is_published = (bool) $config->is_active;
            } elseif (isset($config->is_published)) {
                $config->is_active = (bool) $config->is_published;
            }
        });
    }

    public function period(): BelongsTo
    {
        return $this->belongsTo(Period::class, 'period_id');
    }

    public function rules(): HasMany
    {
        return $this->hasMany(IndicatorRule::class, 'scoring_config_id');
    }

    public function tiers(): HasMany
    {
        return $this->hasMany(ScoringTier::class, 'scoring_config_id')->orderBy('min_score', 'asc');
    }

    public function scoringIndicators(): HasMany
    {
        return $this->hasMany(ScoringIndicator::class, 'scoring_config_id')->orderBy('sort_order', 'asc');
    }
}
