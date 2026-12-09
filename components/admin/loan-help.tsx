import styles from "styles/admin.module.css";

export default function LoanHelp() {
  return (
    <details className={`${styles.panel} ${styles.exhibitionHelp}`}>
      <summary>Por que e quando registrar um empréstimo?</summary>
      <div className={styles.exhibitionHelpBody}>
        <p>
          Use este módulo para planejar o uso temporário de itens, com previsão
          de devolução. Ele reúne com quem o museu está tratando, para qual
          finalidade, as datas previstas e as condições acordadas. O empréstimo
          não transfere a propriedade dos itens.
        </p>
        <h3>Recebido ou cedido?</h3>
        <p>
          <strong>Recebido pelo museu:</strong> uma pessoa ou instituição
          empresta itens ao Museu Flora. <strong>Cedido pelo museu:</strong> o
          Museu Flora empresta itens a outra pessoa ou instituição.
        </p>
        <h3>Caso de uso: fotografias para uma exposição</h3>
        <ol>
          <li>
            Uma instituição parceira aceita emprestar fotografias para uma
            mostra do Museu Flora. Registre um empréstimo recebido, selecione a
            instituição e descreva a finalidade.
          </li>
          <li>
            Informe o período previsto, a data de devolução e o contato para
            combinar os detalhes. Vincule a exposição e o termo que documenta as
            condições, quando disponíveis.
          </li>
          <li>
            A equipe poderá consultar as mesmas informações para acompanhar o
            planejamento. Se a parceria não seguir adiante, cancele o rascunho
            com o motivo, mantendo o histórico.
          </li>
        </ol>
        <p>
          Se o Museu Flora emprestar seus itens à instituição parceira, registre
          um empréstimo cedido. A outra parte será quem receberá os itens.
        </p>
        <h3>Disponível nesta etapa</h3>
        <p>
          Cadastro, consulta, edição e cancelamento de rascunhos, conforme suas
          permissões. A seleção dos itens, aprovação, ativação, devoluções e
          encerramento ainda serão implementados. Salvar o rascunho não registra
          uma movimentação física.
        </p>
      </div>
    </details>
  );
}
