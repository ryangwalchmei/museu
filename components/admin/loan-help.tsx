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
            condições e o documento de seguro, se disponíveis.
          </li>
          <li>
            Abra a consulta, vincule as fotografias e confira suas condições.
            Com os itens e as datas preenchidos, aprove e ative o empréstimo.
          </li>
          <li>
            Registre a expedição pela instituição parceira e o recebimento pelo
            museu. Ao fim da mostra, registre a devolução de cada fotografia ao
            cedente e encerre quando todas estiverem resolvidas.
          </li>
        </ol>
        <p>
          Se o Museu Flora emprestar seus itens à instituição parceira, registre
          um empréstimo cedido. A outra parte será quem receberá os itens.
        </p>
        <h3>Como acompanhar</h3>
        <p>
          Cada item segue sua própria sequência: planejado, expedido, recebido
          pelo tomador e devolvido ao cedente. Assim, você pode registrar
          devoluções parciais sem encerrar o empréstimo antes da hora.
        </p>
        <p>
          Cancele uma participação antes da expedição, informando o motivo. Para
          corrigir um vínculo cadastrado por engano, invalide-o enquanto o
          empréstimo estiver em rascunho. As ações disponíveis dependem das suas
          permissões.
        </p>
        <p>
          Termo e seguro são opcionais, inclusive na aprovação e na ativação. As
          etapas do empréstimo não alteram automaticamente a localização física:
          use o módulo de movimentações para registrar o deslocamento. Perda ou
          não devolução não devem ser registradas como devolução concluída.
        </p>
      </div>
    </details>
  );
}
