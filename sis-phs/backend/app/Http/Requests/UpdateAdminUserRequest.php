<?php

namespace App\Http\Requests;

class UpdateAdminUserRequest extends UserUpsertRequest
{
    public function rules(): array
    {
        return array_merge($this->baseRules(false), [
            'role_code' => ['required', 'in:admin,dinkes,puskesmas,auditor,analis'],
            'district_id' => ['nullable', 'string', 'exists:districts,id'],
            'puskesmas_id' => ['nullable', 'required_if:role_code,puskesmas', 'integer', 'exists:mstr_faskes,id'],
            'managed_puskesmas_ids' => ['sometimes', 'array'],
            'managed_puskesmas_ids.*' => ['integer', 'exists:mstr_faskes,id'],
        ]);
    }
}
