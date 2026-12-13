<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('trx_surveys', function (Blueprint $table) {
            if (!Schema::hasColumn('trx_surveys', 'puskesmas_validation_status')) {
                $table->string('puskesmas_validation_status', 20)
                    ->default('PENDING')
                    ->after('status')
                    ->index();
            }
            if (!Schema::hasColumn('trx_surveys', 'puskesmas_validated_by')) {
                $table->foreignId('puskesmas_validated_by')
                    ->nullable()
                    ->after('puskesmas_validation_status')
                    ->constrained('users')
                    ->nullOnDelete();
            }
            if (!Schema::hasColumn('trx_surveys', 'puskesmas_validated_at')) {
                $table->timestamp('puskesmas_validated_at')
                    ->nullable()
                    ->after('puskesmas_validated_by');
            }
            if (!Schema::hasColumn('trx_surveys', 'puskesmas_validation_note')) {
                $table->text('puskesmas_validation_note')
                    ->nullable()
                    ->after('puskesmas_validated_at');
            }

            if (!Schema::hasColumn('trx_surveys', 'dinkes_validation_status')) {
                $table->string('dinkes_validation_status', 20)
                    ->default('PENDING')
                    ->after('puskesmas_validation_note')
                    ->index();
            }
            if (!Schema::hasColumn('trx_surveys', 'dinkes_validated_by')) {
                $table->foreignId('dinkes_validated_by')
                    ->nullable()
                    ->after('dinkes_validation_status')
                    ->constrained('users')
                    ->nullOnDelete();
            }
            if (!Schema::hasColumn('trx_surveys', 'dinkes_validated_at')) {
                $table->timestamp('dinkes_validated_at')
                    ->nullable()
                    ->after('dinkes_validated_by');
            }
            if (!Schema::hasColumn('trx_surveys', 'dinkes_validation_note')) {
                $table->text('dinkes_validation_note')
                    ->nullable()
                    ->after('dinkes_validated_at');
            }
        });

        // Grant Dinkes role access to Database Survei menu so Dinkes can perform Validasi Kabupaten/Kota
        if (Schema::hasTable('menus') && Schema::hasTable('roles') && Schema::hasTable('role_menu')) {
            $groupSurveys = DB::table('menus')->where('code', 'group-surveys')->first();
            $groupId = $groupSurveys ? $groupSurveys->id : null;

            $menu = DB::table('menus')->where('code', 'dinkes-surveys-database')->first();
            if (!$menu) {
                $menuId = DB::table('menus')->insertGetId([
                    'parent_id' => $groupId,
                    'code' => 'dinkes-surveys-database',
                    'title' => 'Database & Validasi Survei',
                    'path' => '/dinkes/surveys/database',
                    'sort_order' => 5,
                    'is_active' => true,
                    'context_group' => 'surveys',
                    'created_at' => now(),
                    'updated_at' => now(),
                ]);
            } else {
                $menuId = $menu->id;
                DB::table('menus')->where('id', $menuId)->update([
                    'parent_id' => $groupId,
                    'title' => 'Database & Validasi Survei',
                    'path' => '/dinkes/surveys/database',
                    'is_active' => true,
                    'updated_at' => now(),
                ]);
            }

            $dinkesRoleIds = DB::table('roles')
                ->whereIn('code', ['dinkes'])
                ->orWhereIn('name', ['dinkes', 'Dinkes'])
                ->pluck('id')
                ->unique();

            foreach ($dinkesRoleIds as $roleId) {
                $exists = DB::table('role_menu')
                    ->where('role_id', $roleId)
                    ->where('menu_id', $menuId)
                    ->exists();
                if (!$exists) {
                    DB::table('role_menu')->insert([
                        'role_id' => $roleId,
                        'menu_id' => $menuId,
                        'created_at' => now(),
                        'updated_at' => now(),
                    ]);
                }

                // Also ensure parent group-surveys is attached to dinkes role
                if ($groupId) {
                    $parentExists = DB::table('role_menu')
                        ->where('role_id', $roleId)
                        ->where('menu_id', $groupId)
                        ->exists();
                    if (!$parentExists) {
                        DB::table('role_menu')->insert([
                            'role_id' => $roleId,
                            'menu_id' => $groupId,
                            'created_at' => now(),
                            'updated_at' => now(),
                        ]);
                    }
                }
            }
        }
    }

    public function down(): void
    {
        if (Schema::hasTable('menus') && Schema::hasTable('role_menu')) {
            $menu = DB::table('menus')->where('code', 'dinkes-surveys-database')->first();
            if ($menu) {
                DB::table('role_menu')->where('menu_id', $menu->id)->delete();
                DB::table('menus')->where('id', $menu->id)->delete();
            }
        }

        Schema::table('trx_surveys', function (Blueprint $table) {
            foreach (['dinkes_validated_by', 'puskesmas_validated_by'] as $fkCol) {
                if (Schema::hasColumn('trx_surveys', $fkCol)) {
                    $table->dropForeign([$fkCol]);
                }
            }

            $cols = array_filter([
                'puskesmas_validation_status',
                'puskesmas_validated_by',
                'puskesmas_validated_at',
                'puskesmas_validation_note',
                'dinkes_validation_status',
                'dinkes_validated_by',
                'dinkes_validated_at',
                'dinkes_validation_note',
            ], fn (string $col) => Schema::hasColumn('trx_surveys', $col));

            if (!empty($cols)) {
                $table->dropColumn($cols);
            }
        });
    }
};
