import { Args, CLValue } from "casper-js-sdk";

export const AGENT_REGISTRY_PACKAGE_KEY_NAME = "immortal_agent_registry";

/** Runtime args required by every Odra contract install (see odra.dev/docs/backends/casper). */
export function buildOdraInstallArgs(params?: {
  packageHashKeyName?: string;
  allowKeyOverride?: boolean;
  isUpgradable?: boolean;
  isUpgrade?: boolean;
}): Args {
  return Args.fromMap({
    odra_cfg_package_hash_key_name: CLValue.newCLString(
      params?.packageHashKeyName ?? AGENT_REGISTRY_PACKAGE_KEY_NAME,
    ),
    odra_cfg_allow_key_override: CLValue.newCLValueBool(
      params?.allowKeyOverride ?? true,
    ),
    odra_cfg_is_upgradable: CLValue.newCLValueBool(params?.isUpgradable ?? true),
    odra_cfg_is_upgrade: CLValue.newCLValueBool(params?.isUpgrade ?? false),
  });
}
