<?php

use App\Models\Menu;
use App\Models\Role;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        // 1. Update or create top-level standalone 'admin-dashboard'
        $adminDashboard = Menu::query()->firstOrNew(['code' => 'admin-dashboard']);
        $adminDashboard->parent_id = null;
        $adminDashboard->title = 'Dashboard';
        $adminDashboard->path = '/admin/dashboard';
        $adminDashboard->sort_order = 10;
        $adminDashboard->is_active = true;
        $adminDashboard->context_group = 'dashboard';
        $adminDashboard->save();

        // 2. Update or create top-level standalone 'kader-dashboard'
        $kaderDashboard = Menu::query()->firstOrNew(['code' => 'kader-dashboard']);
        $kaderDashboard->parent_id = null;
        $kaderDashboard->title = 'Dashboard';
        $kaderDashboard->path = '/kader/dashboard';
        $kaderDashboard->sort_order = 10;
        $kaderDashboard->is_active = true;
        $kaderDashboard->context_group = 'dashboard';
        $kaderDashboard->save();

        // 3. Sync permissions for admin-dashboard across unified roles (admin, dinkes, puskesmas, analis)
        $rolesToAttach = Role::query()->whereIn('code', ['admin', 'dinkes', 'puskesmas', 'analis'])->get();
        foreach ($rolesToAttach as $role) {
            if (!$role->menus()->where('menus.id', $adminDashboard->id)->exists()) {
                $role->menus()->attach($adminDashboard->id);
            }
        }

        // 4. Ensure kader role has kader-dashboard
        $kaderRole = Role::query()->where('code', 'kader')->first();
        if ($kaderRole && !$kaderRole->menus()->where('menus.id', $kaderDashboard->id)->exists()) {
            $kaderRole->menus()->attach($kaderDashboard->id);
        }

        // 5. Detach and remove obsolete sub-dashboards and the parent group
        $obsoleteCodes = ['group-dashboard', 'puskesmas-dashboard', 'dinkes-dashboard'];
        $obsoleteMenus = Menu::query()->whereIn('code', $obsoleteCodes)->get();

        foreach ($obsoleteMenus as $menu) {
            $menu->roles()->detach();
            $menu->delete();
        }
    }

    public function down(): void
    {
        // Re-create group-dashboard
        $group = Menu::query()->create([
            'code' => 'group-dashboard',
            'title' => 'Dashboard',
            'parent_id' => null,
            'path' => null,
            'sort_order' => 10,
            'is_active' => true,
            'context_group' => 'dashboard',
        ]);

        Menu::query()->whereIn('code', ['admin-dashboard', 'kader-dashboard'])->update([
            'parent_id' => $group->id,
        ]);
    }
};
