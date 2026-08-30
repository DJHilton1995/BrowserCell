export function SimpleApp({ name }: { name: string }) {
  return (
    <div className="flex-1 bg-white flex flex-col h-full items-center justify-center pt-8">
      <div className="text-zinc-400 text-6xl mb-4">🚧</div>
      <h2 className="text-xl font-bold text-zinc-800">{name}</h2>
      <p className="text-zinc-500 mt-2 text-center px-8 text-sm">
        This app is currently under construction. Please check back in the next OS update.
      </p>
    </div>
  );
}
