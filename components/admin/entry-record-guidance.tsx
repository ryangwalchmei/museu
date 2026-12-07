import AdminIcon from "./icons";
import styles from "styles/admin.module.css";

export default function EntryRecordGuidance() {
  return (
    <aside className={styles.formAside}>
      <span className={styles.emptyIcon}>
        <AdminIcon name="documents" />
      </span>
      <h2>Documente a chegada ao museu.</h2>
      <p>
        A entrada registra a chegada do material e não representa sua
        incorporação ao acervo. Aquisição e incorporação são procedimentos
        separados.
      </p>
      <ol>
        <li>
          <strong>Prepare o rascunho</strong>
          <span>
            Informe o motivo e identifique quem entregou o material e o
            proprietário informado, quando conhecidos. Esses agentes não
            precisam ter conta no sistema.
          </span>
        </li>
        <li>
          <strong>Registre as condições</strong>
          <span>
            Inclua prazos, responsabilidades e o comprovante, quando
            disponíveis.
          </span>
        </li>
        <li>
          <strong>Confirme o recebimento</strong>
          <span>
            Após salvar, consulte a entrada e confirme a chegada do material. O
            sistema registrará o usuário responsável.
          </span>
        </li>
      </ol>
      <div className={styles.asideNote}>
        <AdminIcon name="info" />
        <p>
          O número é gerado automaticamente. A edição e o cancelamento ficam
          disponíveis apenas enquanto a entrada estiver em rascunho. Após o
          recebimento, o encerramento depende da resolução de todos os itens
          vinculados. Consulte a entrada para vincular os itens, registrar seus
          desfechos e encerrar o procedimento. Retificações dos vínculos
          preservam os registros anteriores.
        </p>
      </div>
    </aside>
  );
}
