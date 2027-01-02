'use client';

import { use } from 'react';
import { useRouter } from 'next/navigation';
import { RecipeEditor, type RecipeFormValues } from '@/components/recipes/RecipeEditor';
import { recipeFormToUpdate } from '@/components/recipes/recipe-form';
import { useRecipe, useUpdateRecipe, useDeleteRecipe } from '@/lib/hooks/useRecipes';
import { RequireAuth } from '@/components/auth/RequireAuth';
import { toast } from 'sonner';
import { Skeleton } from '@/components/ui/skeleton';

interface PageProps {
    params: Promise<{ id: string }>;
}

export default function EditRecipePage({ params }: PageProps) {
    const { id } = use(params);
    const router = useRouter();
    const { data: recipe, isLoading } = useRecipe(id);
    const updateMutation = useUpdateRecipe();
    const deleteMutation = useDeleteRecipe();

    const save = async (data: RecipeFormValues) => {
        await updateMutation.mutateAsync({ id, data: recipeFormToUpdate(data) });
        toast.success('Recipe updated successfully!');
        router.push(`/recipes/${id}`);
    };
    const remove = async () => {
        await deleteMutation.mutateAsync(id);
        toast.success('Recipe deleted successfully!');
        router.push('/recipes');
    };

    if (isLoading) {
        return (
            <div className="container mx-auto py-4 max-w-4xl">
                <Skeleton className="h-10 w-64 mb-6" />
                <div className="space-y-4">
                    <Skeleton className="h-10 w-full" />
                    <Skeleton className="h-10 w-full" />
                    <Skeleton className="h-32 w-full" />
                </div>
            </div>
        );
    }

    if (!recipe) {
        return (
            <div className="container mx-auto py-4 max-w-4xl">
                <h1 className="text-3xl font-bold">Recipe Not Found</h1>
                <p className="text-muted-foreground mt-2">
                    The recipe you're looking for doesn't exist.
                </p>
            </div>
        );
    }

    return (
        <RequireAuth>
            <div className="container mx-auto py-4 max-w-4xl">
                <div className="mb-6">
                    <h1 className="text-3xl font-bold">Edit Recipe</h1>
                    <p className="text-muted-foreground mt-2">
                        Make changes to "{recipe.name}"
                    </p>
                </div>

                <RecipeEditor
                    recipe={recipe}
                    onSave={save}
                    onDelete={remove}
                    isLoading={updateMutation.isPending || deleteMutation.isPending}
                />
            </div>
        </RequireAuth>
    );
}
