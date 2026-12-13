<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class QuestionDependency extends Model
{
    protected $table = 'mstr_question_dependencies';

    protected $fillable = [
        'question_item_id',
        'depends_on_item_id',
        'operator',
        'trigger_values',
        'action',
        'logic_group',
    ];

    protected $casts = [
        'trigger_values' => 'array',
    ];

    public function questionItem(): BelongsTo
    {
        return $this->belongsTo(YearlyQuestionItem::class, 'question_item_id');
    }

    public function dependsOnItem(): BelongsTo
    {
        return $this->belongsTo(YearlyQuestionItem::class, 'depends_on_item_id');
    }
}
