# AGENTS.md — `app/` (PHP / Laravel 12 / Livewire 3 / Pest 4)

Rules for all PHP code under `app/`. Cross-cutting rules (language, commits,
safety) live in the root `AGENTS.md`.

## Requirements

- `docs/requirements.md` is the source of truth for task fields & business
  rules (§3) and authorization rules (§5). Follow it when changing behavior.

## PHP Version Constraint

- PHP 8.2 syntax only. Do NOT use PHP 8.3/8.4-only features, e.g.:

  - Typed class constants (PHP 8.3+)
  - `#[\Override]` attribute (PHP 8.3+)

- Run `vendor/bin/pint --dirty` after editing any PHP file (Laravel preset).

## Layers & Responsibilities

- **`app/Application/Tasks/`**: Business logic & query building only
  (`TaskQuery`, `TaskFilters`, `TaskActions`). Never put query or mutation
  logic inside Livewire components — components orchestrate, application
  classes execute.
- **`app/Livewire/` & `app/Livewire/Forms/`**: UI orchestration.
  Form validation/persistence belongs in form objects (e.g. `TaskForm`),
  not in component properties or inline actions.
- **`app/Presenters/`**: Data mappers that convert models/DTOs for the UI
  (e.g. `TaskCalendarEventMapper`). No presentation formatting logic inside
  Livewire components.
- **`app/Enums/`**: Backed enums for status, priority, filter, and view
  states. Do not use bare string/int constants for these values.
- **`app/Policies/`**: Authorization. Enforce via `TaskPolicy`; never bypass
  it in favor of hand-written conditions.

## Scoping & Authorization

- Strictly scope all task operations to the authenticated user
  (`$user->tasks()`), never against global `Task` query builders.
- Always authorize inside the action method itself, not only in `mount()`.
  Any wire action can invoke a component method independently.

## Livewire 3 Conventions

- `wire:model` is deferred by default. Use `.live` + debounce only when
  immediate server sync is really required (e.g. `updatedFilters()`).
- Target Livewire events with `->to(Component::class)`, not magic strings.
- Validate all client-provided Livewire input server-side. After a mutation,
  refresh affected components through established events.
- Use Livewire 3 attributes (`#[On]`, `#[Url]`, `#[Validate]`, `#[Modelable]`)
  in the existing component style; do not use legacy interop such as `@this`.
- Isolate third-party DOM (FullCalendar, Flatpickr) with `wire:ignore` and
  explicit events, and clean it up on reinitialization.
- Public properties (including `#[Modelable]` arrays) must remain
  serializable; keep only UI state there.

## Deadline Semantics

- Changing a task deadline must reset `deadline_notified_at` (to `null`) so
  the reminder notification is neither missed nor duplicated.

## Verify

- After changes, run the affected tests:

  ```sh
  ./vendor/bin/pest tests/Feature/Livewire/TaskListTest.php
  ```

  Run the whole suite (`./vendor/bin/pest`) before finalizing a unit.
- See `tests/AGENTS.md` for test conventions.

---

# Laravel Boost Reference

The generic guidance below is reference material only. The project-specific rules
above take precedence. Do not redistribute regenerated Boost guidance verbatim.

=== php rules ===

## PHP

- Always use curly braces for control structures, even if it has one line.

### Constructors
- Use PHP 8 constructor property promotion in `__construct()`.
    - <code-snippet>public function __construct(public GitHub $github) { }</code-snippet>
- Do not allow empty `__construct()` methods with zero parameters.

### Type Declarations
- Always use explicit return type declarations for methods and functions.
- Use appropriate PHP type hints for method parameters.

<code-snippet name="Explicit Return Types and Method Params" lang="php">
protected function isAccessible(User $user, ?string $path = null): bool
{
    ...
}
</code-snippet>

## Comments
- Prefer PHPDoc blocks over comments. Never use comments within the code itself unless there is something _very_ complex going on.

## PHPDoc Blocks
- Add useful array shape type definitions for arrays when appropriate.

## Enums
- Typically, keys in an Enum should be TitleCase. For example: `FavoritePerson`, `BestLake`, `Monthly`.


=== laravel/core rules ===

## Do Things the Laravel Way

- Use `php artisan make:` commands to create new files (i.e. migrations, controllers, models, etc.). You can list available Artisan commands using the `list-artisan-commands` tool.
- If you're creating a generic PHP class, use `php artisan make:class`.
- Pass `--no-interaction` to all Artisan commands to ensure they work without user input. You should also pass the correct `--options` to ensure correct behavior.

### Database
- Always use proper Eloquent relationship methods with return type hints. Prefer relationship methods over raw queries or manual joins.
- Use Eloquent models and relationships before suggesting raw database queries
- Avoid `DB::`; prefer `Model::query()`. Generate code that leverages Laravel's ORM capabilities rather than bypassing them.
- Generate code that prevents N+1 query problems by using eager loading.
- Use Laravel's query builder for very complex database operations.

### Model Creation
- When creating new models, create useful factories and seeders for them too. Ask the user if they need any other things, using `list-artisan-commands` to check the available options to `php artisan make:model`.

### APIs & Eloquent Resources
- For APIs, default to using Eloquent API Resources and API versioning unless existing API routes do not, then you should follow existing application convention.

### Controllers & Validation
- Always create Form Request classes for validation rather than inline validation in controllers. Include both validation rules and custom error messages.
- Check sibling Form Requests to see if the application uses array or string based validation rules.

### Queues
- Use queued jobs for time-consuming operations with the `ShouldQueue` interface.

### Authentication & Authorization
- Use Laravel's built-in authentication and authorization features (gates, policies, Sanctum, etc.).

### URL Generation
- When generating links to other pages, prefer named routes and the `route()` function.

### Configuration
- Use environment variables only in configuration files - never use the `env()` function directly outside of config files. Always use `config('app.name')`, not `env('APP_NAME')`.

### Testing
- When creating models for tests, use the factories for the models. Check if the factory has custom states that can be used before manually setting up the model.
- Faker: Use methods such as `$this->faker->word()` or `fake()->randomDigit()`. Follow existing conventions whether to use `$this->faker` or `fake()`.
- When creating tests, make use of `php artisan make:test [options] {name}` to create a feature test, and pass `--unit` to create a unit test. Most tests should be feature tests.

### Vite Error
- If you receive an "Illuminate\Foundation\ViteException: Unable to locate file in Vite manifest" error, you can run `npm run build` or ask the user to run `npm run dev` or `composer run dev`.


=== laravel/v12 rules ===

## Laravel 12

- Use the `search-docs` tool to get version specific documentation.
- Since Laravel 11, Laravel has a new streamlined file structure which this project uses.

### Laravel 12 Structure
- No middleware files in `app/Http/Middleware/`.
- `bootstrap/app.php` is the file to register middleware, exceptions, and routing files.
- `bootstrap/providers.php` contains application specific service providers.
- **No app\Console\Kernel.php** - use `bootstrap/app.php` or `routes/console.php` for console configuration.
- **Commands auto-register** - files in `app/Console/Commands/` are automatically available and do not require manual registration.

### Database
- When modifying a column, the migration must include all of the attributes that were previously defined on the column. Otherwise, they will be dropped and lost.
- Laravel 11 allows limiting eagerly loaded records natively, without external packages: `$query->latest()->limit(10);`.

### Models
- Casts can and likely should be set in a `casts()` method on a model rather than the `$casts` property. Follow existing conventions from other models.


=== livewire/core rules ===

## Livewire Core
- Use the `search-docs` tool to find exact version specific documentation for how to write Livewire & Livewire tests.
- Use the `php artisan make:livewire [Posts\CreatePost]` artisan command to create new components
- State should live on the server, with the UI reflecting it.
- All Livewire requests hit the Laravel backend, they're like regular HTTP requests. Always validate form data, and run authorization checks in Livewire actions.

## Livewire Best Practices
- Livewire components require a single root element.
- Use `wire:loading` and `wire:dirty` for delightful loading states.
- Add `wire:key` in loops:

    ```blade
    @foreach ($items as $item)
        <div wire:key="item-{{ $item->id }}">
            {{ $item->name }}
        </div>
    @endforeach
    ```

- Prefer lifecycle hooks like `mount()`, `updatedFoo()` for initialization and reactive side effects:

<code-snippet name="Lifecycle hook examples" lang="php">
    public function mount(User $user) { $this->user = $user; }
    public function updatedSearch() { $this->resetPage(); }
</code-snippet>


## Testing Livewire

    <code-snippet name="Testing a Livewire component exists within a page" lang="php">
        $this->get('/posts/create')
        ->assertSeeLivewire(CreatePost::class);
    </code-snippet>


=== livewire/v3 rules ===

## Livewire 3

### Key Changes From Livewire 2
- These things changed in Livewire 2, but may not have been updated in this application. Verify this application's setup to ensure you conform with application conventions.
    - Use `wire:model.live` for real-time updates, `wire:model` is now deferred by default.
    - Components now use the `App\Livewire` namespace (not `App\Http\Livewire`).
    - Use `$this->dispatch()` to dispatch events (not `emit` or `dispatchBrowserEvent`).
    - Use the `components.layouts.app` view as the typical layout path (not `layouts.app`).

### New Directives
- `wire:show`, `wire:transition`, `wire:cloak`, `wire:offline`, `wire:target` are available for use. Use the documentation to find usage examples.

### Alpine
- Alpine is now included with Livewire, don't manually include Alpine.js.
- Plugins included with Alpine: persist, intersect, collapse, and focus.

### Lifecycle Hooks
- You can listen for `livewire:init` to hook into Livewire initialization, and `fail.status === 419` for the page expiring:

<code-snippet name="livewire:load example" lang="js">
document.addEventListener('livewire:init', function () {
    Livewire.hook('request', ({ fail }) => {
        if (fail && fail.status === 419) {
            alert('Your session expired');
        }
    });

    Livewire.hook('message.failed', (message, component) => {
        console.error(message);
    });
});
</code-snippet>
