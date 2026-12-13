<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class SummarySurvey extends Model
{
    protected $table = 'summary_surveys';

    protected $fillable = [
        'period_id',
        'respondent_id',
        'household_id',
        'surveyor_user_id',
        'district_id',
        'puskesmas_id',
        'village_id',
        'survey_year',
        'survey_period',
        'status',
        'is_latest',
        'submitted_at',
        'age_at_survey',
        'iks_score',
        'is_iks_healthy',
        'is_iks_unhealthy',
        'is_phs_healthy',
        'is_healthy',
        'total_applicable',
    ];

    protected $casts = [
        'period_id' => 'integer',
        'respondent_id' => 'integer',
        'is_latest' => 'boolean',
        'iks_score' => 'float',
        'is_iks_healthy' => 'boolean',
        'is_iks_unhealthy' => 'boolean',
        'is_phs_healthy' => 'boolean',
        'is_healthy' => 'boolean',
        'total_applicable' => 'integer',
        'age_at_survey' => 'integer',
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

    public function respondent(): BelongsTo
    {
        return $this->belongsTo(Respondent::class, 'respondent_id');
    }

    public function indicators()
    {
        return $this->hasMany(SummarySurveyIndicator::class, 'survey_id', 'survey_id');
    }

    public function household(): BelongsTo
    {
        return $this->belongsTo(Household::class, 'household_id');
    }

    public function surveyor(): BelongsTo
    {
        return $this->belongsTo(User::class, 'surveyor_user_id');
    }

    public function district(): BelongsTo
    {
        return $this->belongsTo(District::class, 'district_id');
    }

    public function village(): BelongsTo
    {
        return $this->belongsTo(Village::class, 'village_id');
    }
}
