<?php

// Shared UI display rules (docs/requirements.md §4.3): on-screen text lives
// here once so every screen renders the same wording. §5 keeps all text in
// English; additional locales would be added as sibling directories.

return [

    /*
    |--------------------------------------------------------------------------
    | Common display labels
    |--------------------------------------------------------------------------
    */

    // §4.3 Add button: "Add task", in the header of every screen and the
    // mobile daily list's empty-state shortcut.
    'add_task' => 'Add task',

];
