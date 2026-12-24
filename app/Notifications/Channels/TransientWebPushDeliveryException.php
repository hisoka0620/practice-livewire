<?php

namespace App\Notifications\Channels;

use RuntimeException;

/**
 * Thrown when no subscription accepted the push and retryable failures
 * (transient or authentication/configuration) remain. The queue worker
 * retries the job with its configured backoff; after the final attempt
 * the notification's failed() hook releases the claim.
 */
class TransientWebPushDeliveryException extends RuntimeException {}
