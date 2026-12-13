<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Section extends Model
{
    protected $table = 'mstr_sections';

    protected $fillable = [
        'yearly_questionnaire_id',
        'title',
        'description',
        'sort_order',
        'is_active',
    ];

    protected $casts = [
        'sort_order' => 'integer',
        'is_active' => 'boolean',
    ];

    public function questionnaire(): BelongsTo
    {
        return $this->belongsTo(YearlyQuestionnaire::class, 'yearly_questionnaire_id');
    }

    public function items(): HasMany
    {
        return $this->hasMany(YearlyQuestionItem::class, 'section_id')->orderBy('sort_order', 'asc');
    }
}
