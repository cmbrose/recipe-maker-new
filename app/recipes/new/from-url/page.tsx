import { CreateFromUrl } from '@/components/recipes/CreateFromUrl';

export default async function NewFromUrlPage({
    searchParams,
}: {
    searchParams: Promise<{ url?: string | string[] }>;
}) {
    const { url } = await searchParams;
    const initialUrl = typeof url === 'string' ? url : '';

    return (
        <div className="container mx-auto py-8 px-4 max-w-2xl">
            <div className="mb-6">
                <h1 className="text-3xl font-bold">Import Recipe from URL</h1>
                <p className="text-muted-foreground mt-2">
                    Automatically extract recipe details from supported websites
                </p>
            </div>

            <CreateFromUrl key={initialUrl} initialUrl={initialUrl} />
        </div>
    );
}
