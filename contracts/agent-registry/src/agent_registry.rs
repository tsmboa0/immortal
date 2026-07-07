use odra::prelude::*;
use odra::casper_types::U256;

#[odra::module]
pub struct AgentRegistry {
    next_id: Var<U256>,
    metadata_by_id: Mapping<U256, String>,
    owner_by_id: Mapping<U256, Address>,
    status_by_id: Mapping<U256, u8>,
}

#[odra::module]
impl AgentRegistry {
    pub fn init(&mut self) {
        self.next_id.set(U256::one());
    }

    pub fn register(&mut self, metadata_uri: String) -> U256 {
        let caller = self.env().caller();
        let id = self.next_id.get_or_default();
        self.next_id.set(id + U256::one());
        self.metadata_by_id.set(&id, metadata_uri);
        self.owner_by_id.set(&id, caller);
        self.status_by_id.set(&id, 1);
        id
    }

    pub fn set_status(&mut self, agent_id: U256, status: u8) {
        let caller = self.env().caller();
        let owner = self.owner_by_id.get(&agent_id).unwrap_or_revert(self);
        if owner != caller {
            self.env().revert(ExecutionError::KeyNotFound);
        }
        self.status_by_id.set(&agent_id, status);
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use odra::host::{Deployer, NoArgs};

    #[test]
    fn register_agent() {
        let env = odra_test::env();
        let mut contract = AgentRegistry::deploy(&env, NoArgs);
        env.set_caller(env.get_account(0));
        let id = contract.register("https://immortal.test/metadata/1".to_string());
        assert_eq!(id, U256::one());
    }
}
