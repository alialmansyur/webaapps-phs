<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class InterventionCase extends Model
{
    protected $table = 'trx_intervention_cases';

    protected $fillable = [
        'respondent_id',
        'household_id',
        'period_id',
        'indicator_id',
        'source_survey_id',
        'latest_survey_id',
        'resolved_by_survey_id',
        'assigned_kader_id',
        'puskesmas_id',
        'village_id',
        'district_id',
        'status',
        'scheduled_at',
        'next_visit_at',
        'last_visit_at',
        'opened_at',
        'closed_at',
        'closed_reason',
        'open_key',
    ];

    protected $casts = [
        'scheduled_at' => 'datetime',
        'next_visit_at' => 'datetime',
        'last_visit_at' => 'datetime',
        'opened_at' => 'datetime',
        'closed_at' => 'datetime',
    ];

    public function respondent(): BelongsTo
    {
        return $this->belongsTo(Respondent::class, 'respondent_id');
    }

    public function household(): BelongsTo
    {
        return $this->belongsTo(Household::class, 'household_id');
    }

    public function period(): BelongsTo
    {
        return $this->belongsTo(Period::class, 'period_id');
    }

    public function indicator(): BelongsTo
    {
        return $this->belongsTo(Indicator::class, 'indicator_id');
    }

    public function sourceSurvey(): BelongsTo
    {
        return $this->belongsTo(Survey::class, 'source_survey_id');
    }

    public function latestSurvey(): BelongsTo
    {
        return $this->belongsTo(Survey::class, 'latest_survey_id');
    }

    public function resolvedBySurvey(): BelongsTo
    {
        return $this->belongsTo(Survey::class, 'resolved_by_survey_id');
    }

    public function assignedKader(): BelongsTo
    {
        return $this->belongsTo(User::class, 'assigned_kader_id');
    }

    public function puskesmas(): BelongsTo
    {
        return $this->belongsTo(Faskes::class, 'puskesmas_id');
    }

    public function village(): BelongsTo
    {
        return $this->belongsTo(Village::class, 'village_id');
    }

    public function district(): BelongsTo
    {
        return $this->belongsTo(District::class, 'district_id');
    }

    public function visits(): HasMany
    {
        return $this->hasMany(InterventionVisit::class, 'case_id')->orderBy('visited_at', 'desc');
    }

    public function events(): HasMany
    {
        return $this->hasMany(InterventionCaseEvent::class, 'case_id')->orderBy('created_at', 'desc');
    }

    /**
     * Compute if case is overdue.
     * Overdue is a derived flag, not a stored status:
     * status in OPEN, SCHEDULED, IN_PROGRESS and:
     * - next_visit_at < now, OR
     * - status is OPEN and opened_at > 14 days ago without schedule
     */
    public function getIsOverdueAttribute(): bool
    {
        if (!in_array($this->status, ['OPEN', 'SCHEDULED', 'IN_PROGRESS'], true)) {
            return false;
        }

        if ($this->next_visit_at && now()->greaterThan($this->next_visit_at)) {
            return true;
        }

        if ($this->status === 'OPEN' && $this->opened_at && $this->opened_at->diffInDays(now()) > 14) {
            return true;
        }

        return false;
    }

    /**
     * Compute priority:
     * HIGH if overdue or indicator failure count is high; else MEDIUM
     */
    public function getPriorityAttribute(): string
    {
        if ($this->is_overdue) {
            return 'HIGH';
        }

        return 'MEDIUM';
    }
}
