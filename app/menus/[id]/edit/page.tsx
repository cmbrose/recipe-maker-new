'use client';

import { use } from 'react';
import { useRouter } from 'next/navigation';
import { MenuEditor, MenuFormValues } from '@/components/menus/MenuEditor';
import { useMenu, useUpdateMenu, useDeleteMenu } from '@/lib/hooks/useMenus';
import { RequireAuth } from '@/components/auth/RequireAuth';
import { toast } from 'sonner';
import { Skeleton } from '@/components/ui/skeleton';

interface PageProps {
    params: Promise<{ id: string }>;
}

export default function EditMenuPage({ params }: PageProps) {
    const { id } = use(params);
    const router = useRouter();
    const { data: menu, isLoading: isLoadingMenu } = useMenu(id);
    const updateMutation = useUpdateMenu();
    const deleteMutation = useDeleteMenu();

    const save = async (data: MenuFormValues) => {
        try {
            await updateMutation.mutateAsync({ id, data: { name: data.name, recipeIds: data.recipeIds || [] } });
            toast.success('Menu updated successfully!');
            router.push(`/menus/${id}`);
        } catch (error) {
            toast.error(`Failed to update menu: ${error instanceof Error ? error.message : 'Unknown error'}`);
            throw error;
        }
    };

    const remove = async () => {
        try {
            await deleteMutation.mutateAsync(id);
            toast.success('Menu deleted successfully!');
            router.push('/menus');
        } catch (error) {
            toast.error(`Failed to delete menu: ${error instanceof Error ? error.message : 'Unknown error'}`);
            throw error;
        }
    };

    if (isLoadingMenu) {
        return (
            <div className="container mx-auto py-4 max-w-4xl">
                <Skeleton className="h-10 w-64 mb-6" />
                <div className="space-y-4">
                    <Skeleton className="h-10 w-full" />
                    <Skeleton className="h-32 w-full" />
                </div>
            </div>
        );
    }

    if (!menu) {
        return (
            <div className="container mx-auto py-4 max-w-4xl">
                <h1 className="text-3xl font-bold">Menu Not Found</h1>
                <p className="text-muted-foreground mt-2">
                    The menu you're looking for doesn't exist.
                </p>
            </div>
        );
    }

    return (
        <RequireAuth>
            <div className="container mx-auto py-4 max-w-4xl">
                <div className="mb-6">
                    <h1 className="text-3xl font-bold">Edit Menu</h1>
                    <p className="text-muted-foreground mt-2">
                        Make changes to "{menu.name}"
                    </p>
                </div>

                <MenuEditor
                    menu={menu}
                    recipes={menu.recipes}
                    onSave={save}
                    onDelete={remove}
                    isLoading={updateMutation.isPending || deleteMutation.isPending}
                />
            </div>
        </RequireAuth>
    );
}
