'use client';

import { useRouter } from 'next/navigation';
import { RecipeEditor, type RecipeFormValues } from '@/components/recipes/RecipeEditor';
import { useCreateRecipe } from '@/lib/hooks/useRecipes';
import { RequireAuth } from '@/components/auth/RequireAuth';
import type { IngredientGroup } from '@/types/recipe';
import { toast } from 'sonner';

export default function NewRecipePage() {
    const router = useRouter();
    const createMutation = useCreateRecipe();
    const save = async (data: RecipeFormValues) => {
        const recipeData = {
            name: data.name,
            prepTime: data.prepTime || undefined,
            cookTime: data.cookTime || undefined,
            totalTime: data.totalTime || undefined,
            servings: data.servings || undefined,
            ingredients: data.ingredientGroups as IngredientGroup[],
            directions: data.directions,
            previewUrl: data.previewUrl || undefined,
            source: data.source || undefined,
            sourceKind: 'manual' as const,
            tags: data.tags || [],
            notes: data.notes || [],
        };
        const recipe = await createMutation.mutateAsync(recipeData);
        toast.success('Recipe created successfully!');
        router.push(`/recipes/${recipe.id}`);
    };

    return (
        <RequireAuth>
            <div className="container mx-auto py-4 max-w-4xl">
                <div className="mb-6">
                    <h1 className="text-3xl font-bold">Create New Recipe</h1>
                    <p className="text-muted-foreground mt-2">
                        Enter the details of your recipe manually
                    </p>
                </div>

                <RecipeEditor
                    onSave={save}
                    isLoading={createMutation.isPending}
                />
            </div>
        </RequireAuth>
    );
}
