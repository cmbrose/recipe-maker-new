'use client';

import { useRouter } from 'next/navigation';
import { MenuEditor, type MenuFormValues } from '@/components/menus/MenuEditor';
import { useCreateMenu } from '@/lib/hooks/useMenus';
import { RequireAuth } from '@/components/auth/RequireAuth';
import { toast } from 'sonner';

export default function NewMenuPage() {
    const router = useRouter();
    const createMutation = useCreateMenu();
    const save = async (data: MenuFormValues) => {
        try {
            const menu = await createMutation.mutateAsync({ name: data.name, recipeIds: data.recipeIds || [] });
            toast.success('Menu created successfully!');
            router.push(`/menus/${menu.id}`);
        } catch (error) {
            toast.error(`Failed to create menu: ${error instanceof Error ? error.message : 'Unknown error'}`);
            throw error;
        }
    };

    return (
        <RequireAuth>
            <div className="container mx-auto py-4 max-w-4xl">
                <div className="mb-6">
                    <h1 className="text-3xl font-bold">Create New Menu</h1>
                    <p className="text-muted-foreground mt-2">
                        Create a collection of recipes for meal planning
                    </p>
                </div>

                <MenuEditor
                    onSave={save}
                    isLoading={createMutation.isPending}
                />
            </div>
        </RequireAuth>
    );
}
