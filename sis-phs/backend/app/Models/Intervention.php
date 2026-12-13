<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Intervention extends Model
{
    use HasUuids;

    protected $table = 'trx_interventions';

    protected $fillable = [
        'survey_id',
        'kader_id',
        'indicator_id',
        'topic', 
        'result',
        'follow_up',
        'next_visit_at',
        'status',
        'resurvey_id',
        'outcome_notes',
    ];

    public function survey(): BelongsTo
    {
        return $this->belongsTo(Survey::class, 'survey_id');
    }

    public function kader(): BelongsTo
    {
        return $this->belongsTo(User::class, 'kader_id');
    }

    public function indicator(): BelongsTo
    {
        return $this->belongsTo(Indicator::class, 'indicator_id');
    }

    public function resurvey(): BelongsTo
    {
        return $this->belongsTo(Survey::class, 'resurvey_id');
    }
}
