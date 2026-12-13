<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class InterventionVisit extends Model
{
    protected $table = 'trx_intervention_visits';

    protected $fillable = [
        'case_id',
        'kader_id',
        'visited_at',
        'activity_type',
        'topic',
        'result_notes',
        'follow_up_plan',
        'next_visit_at',
        'marks_done',
    ];

    protected $casts = [
        'visited_at' => 'datetime',
        'next_visit_at' => 'datetime',
        'marks_done' => 'boolean',
    ];

    public function case(): BelongsTo
    {
        return $this->belongsTo(InterventionCase::class, 'case_id');
    }

    public function kader(): BelongsTo
    {
        return $this->belongsTo(User::class, 'kader_id');
    }
}
