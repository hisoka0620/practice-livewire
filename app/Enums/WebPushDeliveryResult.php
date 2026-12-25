<?php

namespace App\Enums;

enum WebPushDeliveryResult: string
{
    case Success = 'success';
    case Expired = 'expired';
    case Transient = 'transient';
    case Permanent = 'permanent';
    case AuthenticationConfiguration = 'authentication_configuration';
}
