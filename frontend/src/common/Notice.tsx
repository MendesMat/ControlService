export type NoticeProps = { tone: "error" | "info"; message: string };

export function Notice({ tone, message }: NoticeProps) {
  return (
    <p
      className={`notice notice-${tone}`}
      role={tone === "error" ? "alert" : "status"}
    >
      {message}
    </p>
  );
}
