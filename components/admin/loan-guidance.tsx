import styles from "styles/admin.module.css";

export default function LoanGuidance() {
  return (
    <aside className={styles.panel}>
      <div className={styles.panelHeading}>
        <h2>Planeje o empréstimo</h2>
      </div>
      <div className={`${styles.formBody} ${styles.entryActionBody}`}>
        <p>
          <strong>Recebido:</strong> outra pessoa ou instituição empresta itens
          ao museu. <strong>Cedido:</strong> o museu empresta itens a outra
          pessoa ou instituição.
        </p>
        <p>
          Informe com quem o empréstimo será realizado e para qual finalidade. O
          número é gerado automaticamente.
        </p>
        <p>
          Datas, contato, documentos e exposição são opcionais no rascunho.
          Agentes e documentos cadastrados aqui permanecem em seus próprios
          registros, mesmo se você não salvar o empréstimo.
        </p>
        <p>
          Depois de salvar, abra a consulta para vincular os itens. Preencha as
          datas antes de aprovar. Termo e seguro são opcionais. Após a
          aprovação, ative o empréstimo para registrar expedição, recebimento e
          devolução.
        </p>
        <p>
          Empréstimos não são excluídos. Se o procedimento não for acontecer,
          cancele antes da primeira expedição com uma justificativa para
          preservar o histórico.
        </p>
      </div>
    </aside>
  );
}
