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
        // 1. Create master indicators table
        Schema::create('mstr_indicators', function (Blueprint $table) {
            $table->id();
            $table->string('code', 50)->unique();
            $table->string('name', 255);
            $table->string('short_name', 100)->nullable();
            $table->text('description')->nullable();
            $table->decimal('default_weight', 5, 2)->default(1.00);
            $table->boolean('is_active')->default(true);
            $table->timestamps();
        });

        // 2. Extend mstr_questions with indicator_id, parent_question_id, and dynamic rules
        Schema::table('mstr_questions', function (Blueprint $table) {
            $table->foreignId('indicator_id')
                ->nullable()
                ->after('indicator')
                ->constrained('mstr_indicators')
                ->nullOnDelete();

            $table->foreignId('parent_question_id')
                ->nullable()
                ->after('indicator_id')
                ->constrained('mstr_questions')
                ->nullOnDelete();

            $table->json('applicability_rules')
                ->nullable()
                ->after('max_age');

            $table->text('help_text')
                ->nullable()
                ->after('question_text');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('mstr_questions', function (Blueprint $table) {
            $table->dropForeign(['indicator_id']);
            $table->dropForeign(['parent_question_id']);
            $table->dropColumn(['indicator_id', 'parent_question_id', 'applicability_rules', 'help_text']);
        });

        Schema::dropIfExists('mstr_indicators');
    }
};
