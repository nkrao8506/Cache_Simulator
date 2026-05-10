use std::collections::HashMap;

use rand::Rng;

use crate::cache::{AccessType, CacheBlock};

#[derive(Hash, Eq, PartialEq, Clone, Debug)]
pub struct RLState {
    pub trigger_pc: u64,
    pub access_type: AccessType,
    pub resident_tags: Vec<u64>,
}

impl RLState {
    pub fn from_set(trigger_pc: u64, access_type: AccessType, blocks: &[CacheBlock]) -> Self {
        Self {
            trigger_pc,
            access_type,
            resident_tags: blocks
                .iter()
                .map(|block| if block.valid { block.tag } else { u64::MAX })
                .collect(),
        }
    }
}

#[derive(Debug)]
pub struct RLAgent {
    q_table: HashMap<RLState, Vec<f32>>,
    learning_rate: f32,
    discount_factor: f32,
    exploration_rate: f32,
    ways: usize,
}

impl RLAgent {
    fn bypass_index(&self) -> usize {
        self.ways
    }

    pub fn new(
        ways: usize,
        exploration_rate: f32,
        learning_rate: f32,
        discount_factor: f32,
    ) -> Self {
        assert!(ways > 0, "ways must be greater than zero");
        Self {
            q_table: HashMap::new(),
            learning_rate,
            discount_factor,
            exploration_rate,
            ways,
        }
    }

    fn ensure_state(&mut self, state: &RLState) {
        self.q_table
            .entry(state.clone())
            .or_insert_with(|| vec![0.0; self.ways + 1]);
    }

    pub fn choose_action(&mut self, state: &RLState) -> Option<usize> {
        self.ensure_state(state);
        let q_values = self.q_table.get(state).expect("state must exist");
        let mut rng = rand::thread_rng();

        if rng.gen::<f32>() < self.exploration_rate {
            let sampled = rng.gen_range(0..(self.ways + 1));
            if sampled == self.bypass_index() {
                None
            } else {
                Some(sampled)
            }
        } else {
            let action = q_values
                .iter()
                .enumerate()
                .max_by(|(_, a), (_, b)| a.total_cmp(b))
                .map(|(idx, _)| idx)
                .expect("q-values should not be empty");
            if action == self.bypass_index() {
                None
            } else {
                Some(action)
            }
        }
    }

    pub fn update(
        &mut self,
        state: &RLState,
        action: Option<usize>,
        reward: f32,
        next_state: &RLState,
    ) {
        self.ensure_state(state);
        self.ensure_state(next_state);

        let next_max_q = self.q_table[next_state]
            .iter()
            .copied()
            .reduce(f32::max)
            .unwrap_or(0.0);

        let action_index = action.unwrap_or(self.bypass_index());
        if let Some(q_values) = self.q_table.get_mut(state) {
            let current_q = q_values[action_index];
            q_values[action_index] = current_q
                + self.learning_rate * (reward + self.discount_factor * next_max_q - current_q);
        }
    }

    #[cfg(test)]
    pub fn set_q_values_for_state(&mut self, state: RLState, values: Vec<f32>) {
        assert_eq!(values.len(), self.ways + 1);
        self.q_table.insert(state, values);
    }

    #[cfg(test)]
    pub fn q_value(&self, state: &RLState, action: Option<usize>) -> f32 {
        let action_index = action.unwrap_or(self.bypass_index());
        self.q_table[state][action_index]
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn empty_set(ways: usize) -> Vec<CacheBlock> {
        vec![CacheBlock::default(); ways]
    }

    #[test]
    fn chooses_bypass_when_bypass_q_is_highest() {
        let mut agent = RLAgent::new(2, 0.0, 0.1, 0.9);
        let state = RLState::from_set(10, AccessType::Read, &empty_set(2));
        agent.set_q_values_for_state(state.clone(), vec![0.0, 0.5, 0.8]);

        assert_eq!(agent.choose_action(&state), None);
    }

    #[test]
    fn update_moves_q_toward_target() {
        let mut agent = RLAgent::new(2, 0.0, 0.5, 0.0);
        let state = RLState::from_set(1, AccessType::Read, &empty_set(2));
        let next_state = RLState::from_set(2, AccessType::Write, &empty_set(2));
        agent.set_q_values_for_state(state.clone(), vec![0.0, 0.0, 0.0]);
        agent.set_q_values_for_state(next_state.clone(), vec![0.0, 0.0, 0.0]);

        agent.update(&state, Some(1), 1.0, &next_state);

        assert_eq!(agent.q_value(&state, Some(1)), 0.5);
    }
}
