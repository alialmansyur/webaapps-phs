<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Indicator extends Model
{
    protected $table = 'mstr_indicators';

    protected $fillable = [
        'code',
        'name',
        'short_name',
        'description',
        'default_weight',
        'is_active',
    ];

    protected $casts = [
        'default_weight' => 'decimal:2',
        'is_active' => 'boolean',
    ];

    public function questions(): HasMany
    {
        return $this->hasMany(Question::class, 'indicator_id');
    }

    public function indicatorRules(): HasMany
    {
        return $this->hasMany(IndicatorRule::class, 'indicator_id');
    }
}
