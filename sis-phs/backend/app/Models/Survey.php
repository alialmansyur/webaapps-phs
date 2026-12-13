<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;
use App\Services\SurveySummaryService;

class Survey extends Model
{
    use HasUuids;

    protected $table = 'trx_surveys';

    protected $fillable = [
        'yearly_questionnaire_id',
        'period_id',
        'surveyor_user_id',
        'surveyor_role',
        'respondent_id',
        'age_at_survey',
        'status',
        'puskesmas_validation_status',
        'puskesmas_validated_by',
        'puskesmas_validated_at',
        'puskesmas_validation_note',
        'dinkes_validation_status',
        'dinkes_validated_by',
        'dinkes_validated_at',
        'dinkes_validation_note',
        'submitted_at',
        'notes',
        'revision_count',
        'last_revised_at',
        'survey_type',
        'parent_survey_id',
        'intervention_case_id',
        'void_reason',
        'voided_by',
        'voided_at',
    ];

    protected $casts = [
        'age_at_survey' => 'integer',
        'revision_count' => 'integer',
        'submitted_at' => 'datetime',
        'puskesmas_validated_at' => 'datetime',
        'dinkes_validated_at' => 'datetime',
        'last_revised_at' => 'datetime',
        'voided_at' => 'datetime',
    ];

    public function questionnaire(): BelongsTo
    {
        return $this->belongsTo(YearlyQuestionnaire::class, 'yearly_questionnaire_id');
    }

    public function period(): BelongsTo
    {
        return $this->belongsTo(Period::class, 'period_id');
    }

    public function surveyor(): BelongsTo
    {
        return $this->belongsTo(User::class, 'surveyor_user_id');
    }

    public function respondent(): BelongsTo
    {
        return $this->belongsTo(Respondent::class, 'respondent_id');
    }

    public function answers(): HasMany
    {
        return $this->hasMany(SurveyAnswer::class, 'survey_id');
    }

    public function parentSurvey(): BelongsTo
    {
        return $this->belongsTo(Survey::class, 'parent_survey_id');
    }

    public function childSurveys(): HasMany
    {
        return $this->hasMany(Survey::class, 'parent_survey_id');
    }

    public function interventionCase(): BelongsTo
    {
        return $this->belongsTo(InterventionCase::class, 'intervention_case_id');
    }

    public function cases(): HasMany
    {
        return $this->hasMany(InterventionCase::class, 'latest_survey_id');
    }

    public function sourceCases(): HasMany
    {
        return $this->hasMany(InterventionCase::class, 'source_survey_id');
    }

    public function revisions(): HasMany
    {
        return $this->hasMany(SurveyRevision::class, 'survey_id')->orderBy('revision_no', 'desc');
    }

    public function voidedByUser(): BelongsTo
    {
        return $this->belongsTo(User::class, 'voided_by');
    }

    public function puskesmasValidator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'puskesmas_validated_by');
    }

    public function dinkesValidator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'dinkes_validated_by');
    }

    public function interventions(): HasMany
    {
        return $this->hasMany(Intervention::class, 'survey_id');
    }

    public function summary(): HasOne
    {
        return $this->hasOne(SummarySurvey::class, 'survey_id');
    }

    public function indicatorSummaries(): HasMany
    {
        return $this->hasMany(SummarySurveyIndicator::class, 'survey_id');
    }
}
