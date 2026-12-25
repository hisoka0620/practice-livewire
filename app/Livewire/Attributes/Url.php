<?php

namespace App\Livewire\Attributes;

use Livewire\Features\SupportQueryString\BaseUrl;

/**
 * URL-bound property that ignores non-scalar query values.
 *
 * A malformed link such as `?page[]=1` would otherwise assign an array to a
 * typed property and raise a TypeError. Treating it as absent keeps the
 * property's default, matching requirements §5.3 ("an invalid value is
 * ignored and replaced by the default").
 */
#[\Attribute]
class Url extends BaseUrl
{
    public function setPropertyFromQueryString()
    {
        if (is_array($this->getFromUrlQueryString($this->urlName()))) {
            return;
        }

        parent::setPropertyFromQueryString();
    }
}
