<?php

namespace App\Http\Requests;

use Illuminate\Validation\Rule;

abstract class KaderUserUpsertRequest extends UserUpsertRequest
{
    /**
     * A puskesmas account can only manage kaders of its own faskes, whatever the payload says.
     */
    protected function prepareForValidation(): void
    {
        $actor = $this->user();

        if ($actor?->role?->code === 'puskesmas') {
            $this->merge(['puskesmas_id' => $actor->puskesmas_id]);
        }
    }

    protected function kaderRules(bool $isCreate): array
    {
        $userId = $this->route('id');

        return array_merge($this->baseRules($isCreate), [
            'puskesmas_id' => ['required', 'integer', 'exists:mstr_faskes,id'],
            'village_id' => ['required', 'string', 'exists:reg_villages,id'],
            'kader_code' => ['required', 'string', 'max:50', Rule::unique('users', 'kader_code')->ignore($userId)],
            'coverage_area' => ['nullable', 'string', 'max:255'],
        ]);
    }
}
