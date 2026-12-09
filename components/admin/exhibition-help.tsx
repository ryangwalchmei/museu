import styles from "styles/admin.module.css";

export default function ExhibitionHelp() {
  return (
    <details className={`${styles.panel} ${styles.exhibitionHelp}`}>
      <summary>Por que e quando usar o cadastro de exposições?</summary>
      <div className={styles.exhibitionHelpBody}>
        <p>
          Use este espaço quando o museu estiver organizando uma mostra para o
          público, seja em uma sala, em outro local ou pela internet. Aqui, a
          equipe reúne a proposta da exposição, o período previsto, o local e os
          responsáveis em um registro que todos os usuários autorizados podem
          consultar.
        </p>
        <h3>Para que isso ajuda no dia a dia?</h3>
        <p>
          O cadastro ajuda a responder: qual mostra estamos preparando? Quando
          ela está prevista? Onde acontecerá? Quem organiza e quem cuida da
          curadoria? Assim, essas informações ficam disponíveis para a equipe,
          mesmo quando muda a pessoa responsável pelo trabalho.
        </p>
        <p>
          Você pode registrar uma ideia como rascunho, completar o planejamento
          aos poucos e agendar quando as informações estiverem definidas. Se os
          planos mudarem, pode atualizar o registro ou cancelar a exposição com
          uma justificativa, preservando o motivo para consultas futuras.
        </p>
        <h3>Caso de uso: uma mostra sobre a flora da região</h3>
        <p>
          O Museu Flora decide preparar “Plantas e memórias da nossa região”,
          uma mostra temporária com fotografias e objetos relacionados ao tema.
          A abertura está prevista para janeiro, mas a equipe ainda está
          acertando os detalhes.
        </p>
        <ol>
          <li>
            <strong>Registrar a proposta.</strong> A equipe cadastra um rascunho
            com o título e uma descrição do que pretende apresentar. Isso mantém
            a ideia documentada enquanto o planejamento avança.
          </li>
          <li>
            <strong>Organizar o trabalho.</strong> Informa o salão escolhido, o
            período de janeiro a março, o organizador e o curador. Quem
            consultar o registro saberá onde e quando a mostra está prevista e
            quem procurar para tratar dela.
          </li>
          <li>
            <strong>Confirmar o planejamento.</strong> Com a data de início
            definida, agenda a exposição. Se habilitar a consulta pública, os
            dados públicos passam a ficar disponíveis nessa consulta; as
            observações internas continuam restritas à equipe autorizada.
          </li>
          <li>
            <strong>Lidar com uma mudança.</strong> Se o salão precisar de
            manutenção, a equipe pode ajustar as datas enquanto a exposição
            estiver agendada. Se a mostra não puder acontecer, registra o
            cancelamento e o motivo. Depois, outra pessoa poderá entender o que
            aconteceu sem depender da memória de quem organizou.
          </li>
        </ol>
        <h3>O que está disponível nesta etapa?</h3>
        <p>
          Você já pode registrar e consultar o planejamento, editar, agendar e
          cancelar exposições, conforme suas permissões. Agendar não inicia a
          mostra automaticamente. A seleção dos itens do acervo, o início e o
          encerramento serão disponibilizados em uma próxima etapa.
        </p>
      </div>
    </details>
  );
}
