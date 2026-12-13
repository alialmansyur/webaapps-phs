<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        DB::table('menus')->where('code', 'admin-master-scoring')->update([
            'is_active' => true,
            'title' => 'Matriks & Algoritma Skoring',
        ]);

        DB::table('menus')->whereIn('code', [
            'admin-surveys-validation',
            'admin-surveys-database',
            'puskesmas-reports-desa',
            'dinkes-reports-aggregate',
        ])->update([
            'is_active' => true,
        ]);
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        DB::table('menus')->where('code', 'admin-master-scoring')->update([
            'title' => 'Algoritma Skoring',
        ]);
    }
};
