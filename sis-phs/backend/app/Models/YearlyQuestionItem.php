<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class YearlyQuestionItem extends Model
{
    protected $table = 'mstr_yearly_question_items';

    protected $fillable = [
        'yearly_questionnaire_id',
        'section_id',
        'question_id',
        'parent_item_id',
        'sort_order',
        'is_mandatory',
    ];

    protected $casts = [
        'is_mandatory' => 'boolean',
        'sort_order' => 'integer',
    ];

    public function questionnaire(): BelongsTo
    {
        return $this->belongsTo(YearlyQuestionnaire::class, 'yearly_questionnaire_id');
    }

    public function section(): BelongsTo
    {
        return $this->belongsTo(Section::class, 'section_id');
    }

    public function question(): BelongsTo
    {
        return $this->belongsTo(Question::class, 'question_id');
    }

    public function dependencies(): HasMany
    {
        return $this->hasMany(QuestionDependency::class, 'question_item_id');
    }

    public function dependents(): HasMany
    {
        return $this->hasMany(QuestionDependency::class, 'depends_on_item_id');
    }

    public function parentItem(): BelongsTo
    {
        return $this->belongsTo(self::class, 'parent_item_id');
    }

    public function subItems(): HasMany
    {
        return $this->hasMany(self::class, 'parent_item_id')->orderBy('sort_order', 'asc');
    }
}
