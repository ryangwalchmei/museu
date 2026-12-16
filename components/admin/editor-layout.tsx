import type { ReactNode } from "react";
import AdminIcon from "./icons";
import { formatCollectionDate } from "lib/admin/client";
import ui from "styles/admin-editor.module.css";

export type EditorSection = { id: string; title: string; description: string };
export function AdminFormSection({
  enhanced,
  section,
  number,
  children,
}: {
  enhanced: boolean;
  section: EditorSection;
  number: number;
  children: ReactNode;
}) {
  if (!enhanced) return <>{children}</>;
  return (
    <fieldset className={ui.section} id={section.id} tabIndex={-1}>
      <legend>
        <span>{String(number).padStart(2, "0")}</span>
        {section.title}
      </legend>
      <p className={ui.description}>{section.description}</p>
      {children}
    </fieldset>
  );
}
export default function EditorLayout({
  children,
  sections,
  guidance,
  title,
  description,
  record,
}: {
  children: ReactNode;
  sections: EditorSection[];
  guidance?: ReactNode;
  title: string;
  description: string;
  record?: {
    name: string;
    detail?: string;
    created_at?: string;
    updated_at?: string;
  };
}) {
  return (
    <>
      <section
        className={ui.banner}
        aria-label={
          record ? "Registro em edição" : "Orientações para o cadastro"
        }
      >
        <span className={ui.icon}>
          <AdminIcon name={record ? "edit" : "info"} />
        </span>
        <div className={ui.bannerText}>
          <h2>{record?.name ?? title}</h2>
          <p>{record?.detail ?? description}</p>
        </div>
        {record && (record.created_at || record.updated_at) && (
          <dl>
            {record.created_at && (
              <div>
                <dt>Cadastrado em</dt>
                <dd>
                  <time dateTime={record.created_at}>
                    {formatCollectionDate(record.created_at)}
                  </time>
                </dd>
              </div>
            )}
            {record.updated_at && (
              <div>
                <dt>Atualizado em</dt>
                <dd>
                  <time dateTime={record.updated_at}>
                    {formatCollectionDate(record.updated_at)}
                  </time>
                </dd>
              </div>
            )}
          </dl>
        )}
      </section>
      <div className={ui.layout}>
        {children}
        <aside
          className={ui.guide}
          aria-label={
            record ? "Orientações de edição" : "Orientações de cadastro"
          }
        >
          <nav aria-label="Seções do formulário">
            <p>NESTE FORMULÁRIO</p>
            {sections.map((section, index) => (
              <a key={section.id} href={`#${section.id}`}>
                <span>{String(index + 1).padStart(2, "0")}</span>
                <strong>{section.title}</strong>
                <AdminIcon name="chevron" />
              </a>
            ))}
          </nav>
          {record && (
            <div className={ui.editNote}>
              <h2>{title}</h2>
              <p>{description}</p>
            </div>
          )}
          {guidance && <div className={ui.guidance}>{guidance}</div>}
        </aside>
      </div>
    </>
  );
}
