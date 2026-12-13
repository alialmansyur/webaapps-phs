<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class SummarySurveyIndicator extends Model
{
    protected $table = 'summary_survey_indicators';

    protected $fillable = [
        'survey_id',
        'period_id',
        'indicator_id',
        'indicator_name',
        'district_id',
        'puskesmas_id',
        'village_id',
        'survey_year',
        'survey_period',
        'status',
        'submitted_at',
        'min_age',
        'is_applicable',
        'is_healthy',
    ];

    protected $casts = [
        'period_id' => 'integer',
        'indicator_id' => 'integer',
        'min_age' => 'integer',
        'is_applicable' => 'boolean',
        'is_healthy' => 'boolean',
        'submitted_at' => 'datetime',
    ];

    public function survey(): BelongsTo
    {
        return $this->belongsTo(Survey::class, 'survey_id');
    }

    public function period(): BelongsTo
    {
        return $this->belongsTo(Period::class, 'period_id');
    }

    public function indicator(): BelongsTo
    {
        return $this->belongsTo(Indicator::class, 'indicator_id');
    }
}
