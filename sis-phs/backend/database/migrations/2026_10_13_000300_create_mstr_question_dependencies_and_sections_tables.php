<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        // 1. Create sections table for modular survey steps/cards
        Schema::create('mstr_sections', function (Blueprint $table) {
            $table->id();
            $table->foreignId('yearly_questionnaire_id')->constrained('mstr_yearly_questionnaires')->cascadeOnDelete();
            $table->string('title', 255);
            $table->text('description')->nullable();
            $table->integer('sort_order')->default(0);
            $table->boolean('is_active')->default(true);
            $table->timestamps();
        });

        // 2. Add section_id to yearly question items
        Schema::table('mstr_yearly_question_items', function (Blueprint $table) {
            $table->foreignId('section_id')
                ->nullable()
                ->after('yearly_questionnaire_id')
                ->constrained('mstr_sections')
                ->nullOnDelete();
        });

        // 3. Create question dependencies table (conditional branching engine)
        Schema::create('mstr_question_dependencies', function (Blueprint $table) {
            $table->id();
            $table->foreignId('question_item_id')->constrained('mstr_yearly_question_items')->cascadeOnDelete();
            $table->foreignId('depends_on_item_id')->constrained('mstr_yearly_question_items')->cascadeOnDelete();
            $table->enum('operator', ['EQUALS', 'NOT_EQUALS', 'IN', 'NOT_IN', 'GREATER_THAN', 'LESS_THAN'])
                ->default('EQUALS');
            $table->json('trigger_values'); // e.g. ["Y"], ["MANDIRI", "POSYANDU"]
            $table->enum('action', ['SHOW', 'HIDE', 'REQUIRE', 'DISABLE'])->default('SHOW');
            $table->string('logic_group', 50)->default('AND');
            $table->timestamps();

            $table->index(['question_item_id', 'depends_on_item_id'], 'idx_q_dep_link');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('mstr_question_dependencies');

        Schema::table('mstr_yearly_question_items', function (Blueprint $table) {
            $table->dropForeign(['section_id']);
            $table->dropColumn('section_id');
        });

        Schema::dropIfExists('mstr_sections');
    }
};
