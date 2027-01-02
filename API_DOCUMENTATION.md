# Recipe Maker API Documentation

Base URL: `http://localhost:3000/api`

Write endpoints require an allowlisted Google session. The write examples show
request bodies; supply a valid session cookie when running them.

All responses follow a standard format:
- Success: `{ "data": <response_data> }`
- Error: `{ "error": "<error_type>", "message": "<error_message>", "code": "<stable_error_code>", "details": <optional_details> }`

Recipe and menu names must contain non-whitespace text and be at most 200
characters. Recipes require at least one non-empty ingredient and direction;
an update cannot clear either required collection.
For optional URL fields, send an empty string to clear the value.
Menu recipe IDs must be 24-character hexadecimal document IDs and unique
without regard to letter case.

---

## Recipes

### List Recipes
**GET** `/recipes`

List all recipes with optional filtering, sorting, and pagination.

**Query Parameters:**
- `search` (string) - Search recipes by name (case-insensitive)
- `tags` (string, repeatable) - Comma-separated list of tags (AND logic)
- `tag` (string, repeatable) - A literal tag, including any commas; combined with `tags` using AND logic
- `sourceKind` (string) - Filter by source: `url` or `manual`
- `sort` (string) - Sort field and direction:
  - `name-asc` | `name-desc`
  - `created-asc` | `created-desc`
  - `viewed-asc` | `viewed-desc`
- `page` (number) - Page number (default: 1)
- `limit` (number) - Items per page (default: 20, max: 100)

**Example:**
```bash
curl "http://localhost:3000/api/recipes?search=chicken&tags=dinner,quick&sort=created-desc&page=1&limit=10"
```

**Response:**
```json
{
  "data": {
    "recipes": [...],
    "total": 45,
    "page": 1,
    "limit": 10,
    "totalPages": 5
  }
}
```

---

### Get Recipe
**GET** `/recipes/:id`

Get a single recipe by ID. Views from allowlisted signed-in users are marked as viewed.

**Example:**
```bash
curl "http://localhost:3000/api/recipes/507f1f77bcf86cd799439011"
```

**Response:**
```json
{
  "data": {
    "id": "507f1f77bcf86cd799439011",
    "name": "Fluffy Pancakes",
    "prepTime": "10 mins",
    "cookTime": "15 mins",
    "totalTime": "25 mins",
    "servings": "4",
    "ingredients": [
      {
        "name": "Dry Ingredients",
        "ingredients": ["2 cups all-purpose flour", "..."]
      }
    ],
    "directions": [
      "Mix all dry ingredients..."
    ],
    "tags": ["breakfast", "easy"],
    "notes": [],
    "sourceKind": "manual",
    "createdAt": "2025-01-15T10:30:00Z",
    "updatedAt": "2025-01-15T10:30:00Z"
  }
}
```

---

### Create Recipe
**POST** `/recipes`

Create a new recipe manually.

**Request Body:**
```json
{
  "name": "My Recipe",
  "prepTime": "10 mins",
  "cookTime": "20 mins",
  "totalTime": "30 mins",
  "servings": "4",
  "ingredients": [
    {
      "name": "Main Ingredients",
      "ingredients": ["1 cup flour", "2 eggs"]
    }
  ],
  "directions": [
    "Mix ingredients...",
    "Cook..."
  ],
  "sourceKind": "manual",
  "tags": ["dinner", "easy"],
  "notes": ["Can be frozen"],
  "previewUrl": "https://example.com/image.jpg"
}
```

**Example:**
```bash
curl -X POST "http://localhost:3000/api/recipes" \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Test Recipe",
    "ingredients": [{"ingredients": ["1 cup flour"]}],
    "directions": ["Mix"],
    "sourceKind": "manual"
  }'
```

**Response:** `201 Created`
```json
{
  "data": {
    "id": "...",
    "name": "Test Recipe",
    ...
  }
}
```

---

### Update Recipe
**PUT** `/recipes/:id`

Update an existing recipe. All fields are optional except `id`.
For optional text fields, omit a field to leave it unchanged or send an empty
string to clear it.

**Request Body:** (same as Create, but all fields optional)

**Example:**
```bash
curl -X PUT "http://localhost:3000/api/recipes/507f1f77bcf86cd799439011" \
  -H "Content-Type: application/json" \
  -d '{"name": "Updated Name", "servings": "6"}'
```

**Response:** `200 OK`

---

### Delete Recipe
**DELETE** `/recipes/:id`

Delete a recipe permanently.

Existing menu references are intentionally retained. Menu responses keep the
deleted recipe's ID in `recipeIds` but omit it from the populated `recipes`
list; the UI presents it as unavailable and allows users to remove it. Menu
create/add operations cannot introduce a reference to a recipe that does not
exist, and menu updates may retain only missing IDs that were already present.

**Example:**
```bash
curl -X DELETE "http://localhost:3000/api/recipes/507f1f77bcf86cd799439011"
```

**Response:**
```json
{
  "data": {
    "success": true,
    "id": "507f1f77bcf86cd799439011"
  }
}
```

---

### Create from URL
**POST** `/recipes/from-url` (requires sign-in)

Create a recipe by scraping a supported URL. This operation requires a
signed-in allowlisted user.

**Request Body:**
```json
{
  "url": "https://budgetbytes.com/some-recipe/"
}
```

**Example:**
```bash
curl -X POST "http://localhost:3000/api/recipes/from-url" \
  -H "Content-Type: application/json" \
  -d '{"url": "https://budgetbytes.com/recipe/"}'
```

**Response:** `201 Created` with the imported recipe.

---

### Get All Tags
**GET** `/recipes/tags`

Get all unique tags across all recipes (for autocomplete).

**Example:**
```bash
curl "http://localhost:3000/api/recipes/tags"
```

**Response:**
```json
{
  "data": ["breakfast", "dinner", "easy", "italian", "quick", "soup", "vegetarian"]
}
```

---

### Advanced Search
**GET** `/recipes/search?q=<query>`

Search recipes using advanced query syntax.

**Query Syntax:**
- `tag:dinner` - Filter by tag
- `tag:quick tag:easy` - Multiple tags (AND logic)
- `chicken` - Search by name
- `tag:dinner chicken` - Combined filters and search

**Query Parameters:**
- `q` (string, required) - Search query
- `page` (number) - Page number
- `limit` (number) - Items per page
- `sort` (string) - Sort order

**Example:**
```bash
curl "http://localhost:3000/api/recipes/search?q=tag:dinner+chicken&page=1&limit=10"
```

**Response:** Same as List Recipes

---

### Recently Viewed/Created
**GET** `/recipes/recent?type=<viewed|created>&limit=<number>`

Get recently viewed or created recipes.

**Query Parameters:**
- `type` (string) - `viewed` or `created` (default: `created`)
- `limit` (number) - Number of recipes (default: 10)

**Example:**
```bash
# Recently viewed
curl "http://localhost:3000/api/recipes/recent?type=viewed&limit=5"

# Recently created
curl "http://localhost:3000/api/recipes/recent?type=created&limit=10"
```

**Response:**
```json
{
  "data": [...]
}
```

---

## Menus

### List Menus
**GET** `/menus`

List all menus.

**Example:**
```bash
curl "http://localhost:3000/api/menus"
```

**Response:**
```json
{
  "data": [
    {
      "id": "...",
      "name": "Quick Weeknight Dinners",
      "recipeIds": ["...", "..."],
      "createdAt": "2025-01-15T10:30:00Z",
      "updatedAt": "2025-01-15T10:30:00Z"
    }
  ]
}
```

---

### Get Menu
**GET** `/menus/:id`

Get a single menu with populated recipe details.

**Example:**
```bash
curl "http://localhost:3000/api/menus/507f1f77bcf86cd799439011"
```

**Response:**
```json
{
  "data": {
    "id": "...",
    "name": "Quick Weeknight Dinners",
    "recipeIds": ["...", "..."],
    "recipes": [
      {
        "id": "...",
        "name": "Pasta Aglio e Olio",
        ...
      }
    ],
    "createdAt": "...",
    "updatedAt": "..."
  }
}
```

---

### Create Menu
**POST** `/menus`

Create a new menu.

**Request Body:**
```json
{
  "name": "My Menu",
  "recipeIds": ["507f1f77bcf86cd799439011", "..."]
}
```

**Example:**
```bash
curl -X POST "http://localhost:3000/api/menus" \
  -H "Content-Type: application/json" \
  -d '{"name": "Weekend Meals"}'
```

**Response:** `201 Created`

---

### Update Menu
**PUT** `/menus/:id`

Update a menu (name or recipe IDs).

**Request Body:**
```json
{
  "name": "Updated Name",
  "recipeIds": ["...", "..."]
}
```

**Example:**
```bash
curl -X PUT "http://localhost:3000/api/menus/507f1f77bcf86cd799439011" \
  -H "Content-Type: application/json" \
  -d '{"name": "New Name"}'
```

**Response:** `200 OK`

---

### Delete Menu
**DELETE** `/menus/:id`

Delete a menu permanently.

**Example:**
```bash
curl -X DELETE "http://localhost:3000/api/menus/507f1f77bcf86cd799439011"
```

**Response:**
```json
{
  "data": {
    "success": true,
    "id": "507f1f77bcf86cd799439011"
  }
}
```

---

### Add Recipe to Menu
**POST** `/menus/:id/recipes`

Add a recipe to a menu.

**Request Body:**
```json
{
  "recipeId": "507f1f77bcf86cd799439011"
}
```

**Example:**
```bash
curl -X POST "http://localhost:3000/api/menus/MENU_ID/recipes" \
  -H "Content-Type: application/json" \
  -d '{"recipeId": "RECIPE_ID"}'
```

**Response:**
```json
{
  "data": {
    "id": "...",
    "name": "My Menu",
    "recipeIds": ["...", "RECIPE_ID"]
  }
}
```

---

### Remove Recipe from Menu
**DELETE** `/menus/:id/recipes/:recipeId`

Remove a recipe from a menu.

**Example:**
```bash
curl -X DELETE "http://localhost:3000/api/menus/MENU_ID/recipes/RECIPE_ID"
```

**Response:**
```json
{
  "data": {
    "id": "...",
    "name": "My Menu",
    "recipeIds": ["..."]
  }
}
```

---

### Reorder Recipes in Menu
**PUT** `/menus/:id/recipes`

Reorder recipes in a menu.
The list must contain at least one unique, valid recipe ID. Use the clear-menu
endpoint to remove all recipes. Existing references to deleted recipes may be
included when reordering that menu.

**Request Body:**
```json
{
  "recipeIds": ["RECIPE_ID_1", "RECIPE_ID_2", "RECIPE_ID_3"]
}
```

**Example:**
```bash
curl -X PUT "http://localhost:3000/api/menus/MENU_ID/recipes" \
  -H "Content-Type: application/json" \
  -d '{"recipeIds": ["...","...","..."]}'
```

**Response:** `200 OK`

---

### Clear Menu
**POST** `/menus/:id/clear`

Remove all recipes from a menu.

**Example:**
```bash
curl -X POST "http://localhost:3000/api/menus/MENU_ID/clear"
```

**Response:**
```json
{
  "data": {
    "id": "...",
    "name": "My Menu",
    "recipeIds": []
  }
}
```

---

## Error Responses

### Validation Error (400)
```json
{
  "error": "Validation Error",
  "message": "Invalid request data",
  "code": "validation_error",
  "details": [
    {
      "field": "name",
      "message": "Recipe name is required"
    }
  ]
}
```

### Not Found (404)
```json
{
  "error": "Not Found",
  "message": "Recipe with id '123' not found",
  "code": "recipe_not_found"
}
```

### Duplicate Recipe (409)
```json
{
  "error": "Duplicate Recipe",
  "message": "A recipe from this URL already exists",
  "code": "duplicate_recipe_source",
  "details": {
    "recipeId": "507f1f77bcf86cd799439011"
  }
}
```

### Referenced Recipe Not Found (404)
```json
{
  "error": "Not Found",
  "message": "Recipe with id '123' not found",
  "code": "menu_recipe_not_found",
  "details": {
    "recipeId": "123"
  }
}
```

### Server Error (500)
```json
{
  "error": "Internal Server Error",
  "message": "An unexpected error occurred"
}
```

---

## Testing with curl

### Create a recipe
```bash
curl -X POST http://localhost:3000/api/recipes \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Quick Omelette",
    "prepTime": "5 mins",
    "cookTime": "5 mins",
    "servings": "1",
    "ingredients": [
      {
        "ingredients": [
          "2 eggs",
          "Salt and pepper",
          "1 tbsp butter"
        ]
      }
    ],
    "directions": [
      "Beat eggs with salt and pepper",
      "Melt butter in pan over medium heat",
      "Pour eggs and cook until set"
    ],
    "sourceKind": "manual",
    "tags": ["breakfast", "quick", "easy"]
  }'
```

### Search recipes
```bash
# By name
curl "http://localhost:3000/api/recipes?search=chicken"

# By tags
curl "http://localhost:3000/api/recipes?tags=dinner,quick"

# Combined
curl "http://localhost:3000/api/recipes?search=pasta&tags=italian&sort=name-asc"

# Advanced search
curl "http://localhost:3000/api/recipes/search?q=tag:dinner+tag:quick+chicken"
```

### Create a menu
```bash
# Get recipe IDs first
RECIPE_IDS=$(curl -s "http://localhost:3000/api/recipes" | jq -c '[.data.recipes[0:2][].id]')

# Create menu
curl -X POST http://localhost:3000/api/menus \
  -H "Content-Type: application/json" \
  -d "{\"name\": \"My Test Menu\", \"recipeIds\": $RECIPE_IDS}"
```
