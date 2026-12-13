<?php

namespace App\Http\Controllers;

use App\Models\Indicator;
use Illuminate\Http\Request;
use Illuminate\Support\Str;

class AdminIndicatorController extends Controller
{
    public function index(Request $request)
    {
        $query = Indicator::withCount('questions');

        if ($search = $request->input('search')) {
            $query->where(function ($q) use ($search) {
                $q->where('name', 'like', "%{$search}%")
                  ->orWhere('code', 'like', "%{$search}%")
                  ->orWhere('short_name', 'like', "%{$search}%")
                  ->orWhere('description', 'like', "%{$search}%");
            });
        }

        if ($request->has('is_active')) {
            $query->where('is_active', filter_var($request->input('is_active'), FILTER_VALIDATE_BOOLEAN));
        }

        $perPage = $request->input('perPage', 15);
        $indicators = $query->orderBy('name', 'asc')->paginate($perPage);

        return response()->json($indicators);
    }

    public function show($id)
    {
        $indicator = Indicator::with('questions.options')->findOrFail($id);
        return response()->json($indicator);
    }

    public function store(Request $request)
    {
        $validated = $request->validate([
            'code' => 'required|string|max:50|unique:mstr_indicators,code',
            'name' => 'required|string|max:255',
            'display_group' => 'nullable|string|max:100',
            'description' => 'nullable|string',
            'is_active' => 'boolean',
        ]);

        $indicator = Indicator::create([
            'code' => strtoupper(trim($validated['code'])),
            'name' => trim($validated['name']),
            'display_group' => $validated['display_group'] ?? 'Umum',
            'description' => $validated['description'] ?? null,
            'is_active' => $validated['is_active'] ?? true,
        ]);

        return response()->json(['message' => 'Indikator berhasil ditambahkan.', 'data' => $indicator], 201);
    }

    public function update(Request $request, $id)
    {
        $indicator = Indicator::findOrFail($id);

        $validated = $request->validate([
            'code' => 'required|string|max:50|unique:mstr_indicators,code,' . $indicator->id,
            'name' => 'required|string|max:255',
            'display_group' => 'nullable|string|max:100',
            'description' => 'nullable|string',
            'is_active' => 'boolean',
        ]);

        $indicator->update([
            'code' => strtoupper(trim($validated['code'])),
            'name' => trim($validated['name']),
            'display_group' => $validated['display_group'] ?? 'Umum',
            'description' => $validated['description'] ?? null,
            'is_active' => $validated['is_active'] ?? true,
        ]);

        return response()->json(['message' => 'Indikator berhasil diperbarui.', 'data' => $indicator]);
    }

    public function destroy($id)
    {
        $indicator = Indicator::withCount('questions')->findOrFail($id);

        if ($indicator->questions_count > 0) {
            return response()->json([
                'message' => 'Indikator masih terhubung dengan ' . $indicator->questions_count . ' pertanyaan. Lepaskan relasi terlebih dahulu.'
            ], 422);
        }

        $rulesCount = \App\Models\IndicatorRule::where('indicator_id', $id)->count();
        if ($rulesCount > 0) {
            return response()->json([
                'message' => 'Indikator masih digunakan dalam ' . $rulesCount . ' aturan skoring. Hapus atau ubah aturan tersebut terlebih dahulu.'
            ], 422);
        }

        $indicator->delete();
        return response()->json(['message' => 'Indikator berhasil dihapus.']);
    }
}
