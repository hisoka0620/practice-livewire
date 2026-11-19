# AGENTS.md — `resources/views/` (Blade / Flux UI 2)

Rules for Blade templates under `resources/views/`. Cross-cutting rules
(language, commits, safety) live in the root `AGENTS.md`.

## Requirements

- `docs/requirements.md` §4 (screens & display rules) and §5 (all on-screen
  text in English) are the source of truth for screen structure.
- `docs/design/DESIGN.md` is the source of truth for colors, typography,
  radius, and component styles (see root `AGENTS.md`, Design References).

## Flux UI 2

- Use the free edition only. Do not use Pro-only components or features.
- Prefer Flux components (`<flux:...>`) over hand-built markup.
- Never edit files under `vendor/livewire/flux*`. Local overrides live in
  `resources/views/flux/` only.
- `resources/views/livewire/` holds Livewire component templates.

## No Business Logic in Views

- Do not query models or mutate state inside Blade files.
- Avoid `@php` blocks for anything beyond simple presentation helpers.
  Compute values in Livewire components, form objects, or `app/Presenters/`
  mappers (see `app/AGENTS.md`).

## Markup & Styling

- Tailwind CSS 4 is utility-first: style via class names in markup.
  No inline `style=""` attributes and no new CSS frameworks.
- Reusable styling goes into Flux components or `resources/css/`
  (see `resources/css/AGENTS.md`).
- Keep `data-*` attributes and Alpine `x-...` hooks consistent with the JS
  components in `resources/js/` (see `resources/js/AGENTS.md`).
- Escape user-controlled values with Blade's `{{ }}` output. Render generated
  HTML only through an existing audited sanitization helper.
- Use semantic, keyboard-accessible controls with visible focus, labels, and
  accessible names for icon-only buttons. Modals must support Escape and
  restore focus.
- Keep list and calendar views responsive across supported screen sizes.

Volt may colocate UI code and markup, but task queries, mutations, validation,
and authorization must still follow the application-layer rules in
`app/AGENTS.md`.

## Tailwind CSS 4 Utility Syntax

Tailwind 4.1 compiles without a build error and silently drops classes it
cannot resolve — an invalid v3-era class is invisible until the styled
element breaks. When writing or renaming classes, follow the v4 canonical
forms below.

- **Important modifier is suffix-only**: `px-1!`, `h-10!` and
  `sm:has-[#task-calendar]:px-4!` (variants first, `!` last). The v3 leading
  form (`!px-1`) must not be used, and `!variant:utility` ordering such as
  `!dark:text-green-400` compiles to nothing — the correct form is
  `dark:text-green-400!`.
- **Renamed scale members** (v4 upgrade guide): the v3 "small" sizes are
  `shadow-xs` / `rounded-xs` / `blur-xs` / `backdrop-blur-xs` /
  `drop-shadow-xs` — not the v3 `*-sm` meaning. Bare v3 names (`shadow`,
  `blur`, `rounded`) still compile as deprecated aliases; prefer the
  canonical v4 names in new code.
- **To suppress an outline while keeping box-shadow rings**, use
  `outline-hidden` (the old `outline-none` intent); `outline-none` now
  simply sets `outline-style: none`.
- **Removed in v4**: `bg-opacity-*` / `text-opacity-*` (use
  `text-red-500/30`), `flex-shrink-*` / `flex-grow-*` (use `shrink-*` /
  `grow-*`).
- **Verify before leaning on a new utility:** run `npm run build` and, for
  anything unusual (custom variants, `@apply`, arbitrary values), confirm
  the escaped selector is present in `public/build/assets/app-*.css` —
  e.g. `h-10!` must appear as `.h-10\!` in the built CSS.

## Livewire Attributes

- `wire:model` is deferred by default; add `.live` (+ debounce) only when
  immediate server sync is required.
- Alpine `@click` / `x-data` may orchestrate UI presentation, but persistence
  goes through Livewire actions — which must authorize inside the action
  method (see `app/AGENTS.md`).

---

# Laravel Boost Reference

The generic guidance below is reference material only. The project-specific rules
above take precedence. Do not redistribute regenerated Boost guidance verbatim.

=== fluxui-free/core rules ===

## Flux UI Free

- This project is using the free edition of Flux UI. It has full access to the free components and variants, but does not have access to the Pro components.
- Flux UI is a component library for Livewire. Flux is a robust, hand-crafted, UI component library for your Livewire applications. It's built using Tailwind CSS and provides a set of components that are easy to use and customize.
- You should use Flux UI components when available.
- Fallback to standard Blade components if Flux is unavailable.
- If available, use Laravel Boost's `search-docs` tool to get the exact documentation and code snippets available for this project.
- Flux UI components look like this:

<code-snippet name="Flux UI Component Usage Example" lang="blade">
    <flux:button variant="primary"/>
</code-snippet>


### Available Components
This is correct as of Boost installation, but there may be additional components within the codebase.

<available-flux-components>
avatar, badge, brand, breadcrumbs, button, callout, checkbox, dropdown, field, heading, icon, input, modal, navbar, otp-input, profile, radio, select, separator, skeleton, switch, text, textarea, tooltip
</available-flux-components>


=== volt/core rules ===

## Livewire Volt

- This project uses Livewire Volt for interactivity within its pages. New pages requiring interactivity must also use Livewire Volt. There is documentation available for it.
- Make new Volt components using `php artisan make:volt [name] [--test] [--pest]`
- Volt is a **class-based** and **functional** API for Livewire that supports single-file components, allowing a component's PHP logic and Blade templates to co-exist in the same file
- Livewire Volt allows PHP logic and Blade templates in one file. Components use the `@volt` directive.
- You must check existing Volt components to determine if they're functional or class based. If you can't detect that, ask the user which they prefer before writing a Volt component.

### Volt Functional Component Example

<code-snippet name="Volt Functional Component Example" lang="php">
@volt
<?php
use function Livewire\Volt\{state, computed};

state(['count' => 0]);

$increment = fn () => $this->count++;
$decrement = fn () => $this->count--;

$double = computed(fn () => $this->count * 2);
?>

<div>
    <h1>Count: {{ $count }}</h1>
    <h2>Double: {{ $this->double }}</h2>
    <button wire:click="increment">+</button>
    <button wire:click="decrement">-</button>
</div>
@endvolt
</code-snippet>


### Volt Class Based Component Example
To get started, define an anonymous class that extends Livewire\Volt\Component. Within the class, you may utilize all of the features of Livewire using traditional Livewire syntax:


<code-snippet name="Volt Class-based Volt Component Example" lang="php">
use Livewire\Volt\Component;

new class extends Component {
    public $count = 0;

    public function increment()
    {
        $this->count++;
    }
} ?>

<div>
    <h1>{{ $count }}</h1>
    <button wire:click="increment">+</button>
</div>
</code-snippet>


### Testing Volt & Volt Components
- Use the existing directory for tests if it already exists. Otherwise, fallback to `tests/Feature/Volt`.

<code-snippet name="Livewire Test Example" lang="php">
use Livewire\Volt\Volt;

test('counter increments', function () {
    Volt::test('counter')
        ->assertSee('Count: 0')
        ->call('increment')
        ->assertSee('Count: 1');
});
</code-snippet>


<code-snippet name="Volt Component Test Using Pest" lang="php">
declare(strict_types=1);

use App\Models\{User, Product};
use Livewire\Volt\Volt;

test('product form creates product', function () {
    $user = User::factory()->create();

    Volt::test('pages.products.create')
        ->actingAs($user)
        ->set('form.name', 'Test Product')
        ->set('form.description', 'Test Description')
        ->set('form.price', 99.99)
        ->call('create')
        ->assertHasNoErrors();

    expect(Product::where('name', 'Test Product')->exists())->toBeTrue();
});
</code-snippet>


### Common Patterns


<code-snippet name="CRUD With Volt" lang="php">
<?php

use App\Models\Product;
use function Livewire\Volt\{state, computed};

state(['editing' => null, 'search' => '']);

$products = computed(fn() => Product::when($this->search,
    fn($q) => $q->where('name', 'like', "%{$this->search}%")
)->get());

$edit = fn(Product $product) => $this->editing = $product->id;
$delete = fn(Product $product) => $product->delete();

?>

<!-- HTML / UI Here -->
</code-snippet>

<code-snippet name="Real-Time Search With Volt" lang="php">
    <flux:input
        wire:model.live.debounce.300ms="search"
        placeholder="Search..."
    />
</code-snippet>

<code-snippet name="Loading States With Volt" lang="php">
    <flux:button wire:click="save" wire:loading.attr="disabled">
        <span wire:loading.remove>Save</span>
        <span wire:loading>Saving...</span>
    </flux:button>
</code-snippet>

## Verify

- `npm run build` is required after any Blade edit.
