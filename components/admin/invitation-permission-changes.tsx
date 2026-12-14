import {
  featureCatalog,
  type FeatureCode,
} from "models/authorization/feature-catalog";
import styles from "styles/admin.module.css";

export default function InvitationPermissionChanges({
  additionalFeatures,
  excludedFeatures,
}: {
  additionalFeatures: string[];
  excludedFeatures: string[];
}) {
  return (
    <div className={styles.invitationPermissionChanges}>
      {[
        { title: "Permissões adicionais", features: additionalFeatures },
        { title: "Permissões removidas", features: excludedFeatures },
      ]
        .filter((group) => group.features.length > 0)
        .map((group) => (
          <div key={group.title}>
            <h3>{group.title}</h3>
            <ul>
              {group.features.map((code) => (
                <li key={code}>
                  <strong>
                    {featureCatalog[code as FeatureCode]?.name ?? code}
                  </strong>
                  <code>{code}</code>
                </li>
              ))}
            </ul>
          </div>
        ))}
    </div>
  );
}
