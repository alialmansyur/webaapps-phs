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
        // 1. Soft-disable decommissioned menus
        DB::table('menus')->whereIn('code', [
            'admin-surveys-validation',
            'puskesmas-surveys-verification',
            'kader-interventions-log',
        ])->update(['is_active' => false]);

        // 2. Ensure admin-surveys-database title is 'Database Survei'
        DB::table('menus')->where('code', 'admin-surveys-database')->update([
            'title' => 'Database Survei',
            'is_active' => true,
        ]);

        // 3. Find parent group-surveys
        $groupSurveys = DB::table('menus')->where('code', 'group-surveys')->first();
        $groupId = $groupSurveys ? $groupSurveys->id : null;

        // 4. Create or update puskesmas-surveys-database
        $menu = DB::table('menus')->where('code', 'puskesmas-surveys-database')->first();
        if (!$menu) {
            $menuId = DB::table('menus')->insertGetId([
                'parent_id' => $groupId,
                'code' => 'puskesmas-surveys-database',
                'title' => 'Database Survei',
                'path' => '/puskesmas/surveys/database',
                'sort_order' => 4,
                'is_active' => true,
                'context_group' => 'surveys',
                'created_at' => now(),
                'updated_at' => now(),
            ]);
        } else {
            $menuId = $menu->id;
            DB::table('menus')->where('id', $menuId)->update([
                'parent_id' => $groupId,
                'title' => 'Database Survei',
                'path' => '/puskesmas/surveys/database',
                'is_active' => true,
                'updated_at' => now(),
            ]);
        }

        // 5. Attach puskesmas-surveys-database to puskesmas and admin roles
        $roles = DB::table('roles')->whereIn('name', ['admin', 'puskesmas'])->pluck('id', 'name');
        foreach ($roles as $roleId) {
            $exists = DB::table('role_menu')->where('role_id', $roleId)->where('menu_id', $menuId)->exists();
            if (!$exists) {
                DB::table('role_menu')->insert([
                    'role_id' => $roleId,
                    'menu_id' => $menuId,
                    'created_at' => now(),
                    'updated_at' => now(),
                ]);
            }
        }
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        DB::table('menus')->whereIn('code', [
            'admin-surveys-validation',
            'puskesmas-surveys-verification',
            'kader-interventions-log',
        ])->update(['is_active' => true]);

        $menu = DB::table('menus')->where('code', 'puskesmas-surveys-database')->first();
        if ($menu) {
            DB::table('role_menu')->where('menu_id', $menu->id)->delete();
            DB::table('menus')->where('id', $menu->id)->delete();
        }
    }
};
