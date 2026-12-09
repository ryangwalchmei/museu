import styles from "styles/admin.module.css";

export default function ExhibitionGuidance() {
  return (
    <aside className={styles.panel}>
      <div className={styles.panelHeading}>
        <h2>Planeje a exposição</h2>
      </div>
      <div className={`${styles.formBody} ${styles.entryActionBody}`}>
        <p>
          O código é gerado automaticamente. Salvar cria um rascunho que pode
          ser completado depois.
        </p>
        <p>
          Para agendar, informe a data de início e confirme a ação na consulta
          da exposição. As datas não alteram a situação automaticamente.
        </p>
        <p>
          A consulta pública só fica disponível quando a exposição está marcada
          como pública e está agendada, em andamento ou encerrada. Observações
          internas permanecem restritas.
        </p>
        <p>
          Rascunhos podem ser excluídos com justificativa. Exposições agendadas
          podem ser editadas ou canceladas, preservando o histórico.
        </p>
      </div>
    </aside>
  );
}
