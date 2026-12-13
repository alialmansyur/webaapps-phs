<?php

namespace App\Http\Requests;

class StoreKaderUserRequest extends KaderUserUpsertRequest
{
    public function rules(): array
    {
        return $this->kaderRules(true);
    }
}
