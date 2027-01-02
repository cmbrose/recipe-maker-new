# Recipe Maker REST API

The local base URL is `http://localhost:3000/api`. Recipe and menu GETs are
public; all recipe and menu writes require a current Google web session whose
email is still allowlisted. Obtain the session through the browser sign-in
flow; the examples below showing write bodies are not unauthenticated curl
commands. Protect session cookies like passwords. MCP uses a separate OAuth
access token, not a web cookie; see [MCP_INTEGRATION.md](MCP_INTEGRATION.md).

REST successes use `{"data": ...}`. Recipe and menu timestamps are JSON
date-time strings. IDs are 24 hexadecimal characters. The health and MCP
endpoints do not use the REST envelope.

## Recipes

### List: `GET /recipes`

Returns `{"data":{"recipes":[...],"total":45,"page":1,"limit":20,"totalPages":3}}`.
Filters:

| Parameter | Meaning |
| --- | --- |
| `search` | Name substring. The database query is case-sensitive. |
| `tags` | Comma-separated or repeated parameter; all tags must match exactly. |
| `sourceKind` | `url` or `manual`. |
| `sort` | `name-asc`, `name-desc`, `created-asc`, `created-desc`, `viewed-asc`, or `viewed-desc`; default `created-desc`. |
| `page` | Positive integer; default 1. |
| `limit` | Positive integer; default 20, capped at 100. |

Non-positive or malformed page and limit values are ignored. Invalid nonempty
`sort` or `sourceKind` values return 400.

```bash
curl 'http://localhost:3000/api/recipes?tags=dinner,quick&sort=created-desc&page=1&limit=10'
```

### Get: `GET /recipes/:id`

Returns `{"data": <recipe>}`, or 404 for a valid ID that does not exist. An
allowlisted signed-in view asynchronously updates the shared `lastViewed`;
the returned object is read before that update.

### Create: `POST /recipes`

Returns 201 with the created recipe. `name`, `sourceKind`, at least one
ingredient group, and at least one nonempty direction are required.
`sourceKind` is `manual` or `url`. Each group has an optional `name` and an
`ingredients` array of nonempty strings. Optional fields include `prepTime`,
`cookTime`, `totalTime`, `servings`, `previewUrl`, `source`, `tags`, and
`notes`; the two URL fields must be HTTP(S) URLs or empty strings. Tags and
notes default to empty arrays.

```json
{
  "name": "Quick Omelette",
  "ingredients": [{"ingredients": ["2 eggs", "1 tbsp butter"]}],
  "directions": ["Beat eggs", "Cook in butter"],
  "sourceKind": "manual",
  "tags": ["breakfast"]
}
```

### Update: `PUT /recipes/:id`

Returns the updated recipe. Fields from create are optional; `lastViewed` may
also be an ISO date-time string. The path supplies the ID. Omit a field to
leave it unchanged; an empty string clears an optional text field. Array
fields replace the existing arrays. A valid missing recipe returns 404.

### Delete: `DELETE /recipes/:id`

Returns `{"data":{"success":true,"id":"..."}}`; a valid missing recipe
returns 404. Deleting a recipe does not remove its ID from menus.

### Import: `POST /recipes/from-url`

Send `{"url":"https://www.budgetbytes.com/example/"}`. The URL must be
HTTP(S) and from a [supported site](README.md#supported-recipe-sites).
Returns 201 and the imported recipe. The URL is normalized by removing its
fragment and a trailing path slash before duplicate checking. A duplicate
returns 409; an unsupported site or parsing error returns 400, and a fetch
error returns 502. Import is performed synchronously.

### Tags: `GET /recipes/tags`

Returns `{"data":["breakfast","dinner"]}`, the sorted unique recipe tags.

### Search: `GET /recipes/search?q=...`

`q` is required. Whitespace-separated `tag:value` tokens select exact tags
with AND logic; the remaining words form a name search. The endpoint accepts
`sourceKind`, `sort`, `page`, and `limit` as above. The `q` search and tags
replace any `search` and `tags` query parameters. The response is the list
envelope above.

```bash
curl 'http://localhost:3000/api/recipes/search?q=tag:dinner+chicken&page=1'
```

### Recent: `GET /recipes/recent`

`type=viewed` returns recipes with a `lastViewed`, newest first. Other values
or an omitted type return recently created recipes. `limit` defaults to 10
and is capped at 100. Returns `{"data":[...]}`.

## Menus

| Method and path | Behavior |
| --- | --- |
| `GET /menus` | Returns `{"data":[...]}`, newest first. |
| `GET /menus/:id` | Returns a menu with a `recipes` array in menu order; missing referenced recipes are omitted. A missing menu returns 404. |
| `POST /menus` | Accepts `{"name":"Weekend","recipeIds":[]}`; `recipeIds` is optional. Returns 201 and the menu. |
| `PUT /menus/:id` | Replaces supplied `name` and/or `recipeIds`; returns the menu. |
| `DELETE /menus/:id` | Returns `{"data":{"success":true,"id":"..."}}`, including for an already missing valid ID. |
| `POST /menus/:id/recipes` | Accepts `{"recipeId":"507f1f77bcf86cd799439011"}`; adds it unless already present. Returns the menu. |
| `DELETE /menus/:id/recipes/:recipeId` | Removes matching IDs and returns the menu. |
| `PUT /menus/:id/recipes` | Accepts `{"recipeIds":["507f1f77bcf86cd799439011"]}`; replaces the list and requires at least one item. Returns the menu. |
| `POST /menus/:id/clear` | Empties the list and returns the menu. |

Menu name must be nonempty. The current write paths do not validate that
referenced recipe IDs exist or that a replacement is a permutation of the
previous list. A menu detail lookup supports at most 100 distinct recipe IDs.

## Errors and operational endpoints

REST errors generally use `{"error":"...","message":"...","details":...}`;
`details` is optional. Validation errors are 400 and include a list of
`{"field":"...","message":"..."}` entries. Malformed JSON is 400; absent
sessions are 401, and no-longer-allowlisted users are 403. Requests over 1 MiB
return 413; rate-limited requests return 429 and `Retry-After`.

Not every missing or malformed ID is mapped to 404: currently invalid IDs and
some missing-menu mutations can produce a generic 500. Unexpected errors use
`{"error":"Internal Server Error","message":"An unexpected error occurred"}`
(development may include `details`). Maintenance mode and proxy rejections
can return plain text instead of the REST envelope.

`GET /api/live` and `GET /api/health` are public liveness checks, not database
checks. `GET /api/ready` checks the database and requires the dedicated
readiness bearer token; it returns `{"status":"healthy"}` on success. Never
put the token in a URL or logs. See
[PRODUCTION_DEPLOYMENT.md](PRODUCTION_DEPLOYMENT.md).
