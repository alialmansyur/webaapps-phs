<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class SurveyRevision extends Model
{
    public $timestamps = false;

    protected $table = 'trx_survey_revisions';

    protected $fillable = [
        'survey_id',
        'revision_no',
        'edited_by',
        'reason',
        'before',
        'after',
        'summary_before',
        'summary_after',
        'created_at',
    ];

    protected $casts = [
        'revision_no' => 'integer',
        'before' => 'array',
        'after' => 'array',
        'summary_before' => 'array',
        'summary_after' => 'array',
        'created_at' => 'datetime',
    ];

    public function survey(): BelongsTo
    {
        return $this->belongsTo(Survey::class, 'survey_id');
    }

    public function editor(): BelongsTo
    {
        return $this->belongsTo(User::class, 'edited_by');
    }
}
