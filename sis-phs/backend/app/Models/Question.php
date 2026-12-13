<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Question extends Model
{
    protected $table = 'mstr_questions';

    protected $fillable = [
        'code',
        'indicator',
        'indicator_id',
        'parent_question_id',
        'question_text',
        'help_text',
        'input_type',
        'min_age',
        'max_age',
        'applicability_rules',
        'is_active',
    ];

    protected $casts = [
        'is_active' => 'boolean',
        'min_age' => 'integer',
        'max_age' => 'integer',
        'applicability_rules' => 'array',
    ];

    public function options(): HasMany
    {
        return $this->hasMany(QuestionOption::class, 'question_id')->orderBy('sort_order', 'asc');
    }

    public function indicatorRecord(): BelongsTo
    {
        return $this->belongsTo(Indicator::class, 'indicator_id');
    }

    public function indicatorModel(): BelongsTo
    {
        return $this->belongsTo(Indicator::class, 'indicator_id');
    }

    public function parentQuestion(): BelongsTo
    {
        return $this->belongsTo(Question::class, 'parent_question_id');
    }

    public function subQuestions(): HasMany
    {
        return $this->hasMany(Question::class, 'parent_question_id');
    }

    public function indicatorRules(): HasMany
    {
        return $this->hasMany(IndicatorRule::class, 'question_id');
    }
}
