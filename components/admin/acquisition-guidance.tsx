import styles from "styles/admin.module.css";

export default function AcquisitionGuidance() {
  return (
    <aside className={styles.panel}>
      <div className={styles.panelHeading}>
        <h2>Sobre a aquisição</h2>
      </div>
      <div className={styles.formBody}>
        <p>
          Registre como o museu pretende adquirir a propriedade dos itens. A
          entrada registra a chegada do material; a aquisição registra sua
          obtenção.
        </p>
        <p>
          O número é gerado automaticamente. Preencha apenas as informações
          conhecidas; a data e o valor são opcionais.
        </p>
        <p>
          Salvar cria um rascunho. Depois, consulte a aquisição para vincular os
          itens e aprová-la. A aprovação incorpora todos os itens vinculados.
        </p>
        <p>
          Rascunhos podem ser editados ou cancelados com justificativa. O
          histórico será preservado.
        </p>
      </div>
    </aside>
  );
}
